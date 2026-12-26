-- Mudança de cidade pelo app: fecha o que faltava para a regra do
-- ADR-20260816 valer no banco. Quem pode mudar, para onde, e o limite de uma
-- saída por vez (locality_memberships_one_leaving_per_user_idx) não mudam.
--
--   1. O prazo na cidade antiga vai de hoje a 180 dias. A rota já conferia, mas
--      a função também é chamável direto pela Data API: um prazo sem teto dava
--      duas cidades ativas para sempre.
--   2. O bairro do perfil é da cidade antiga. Ele sai na mudança, senão a conta
--      aparece como "Adrianópolis, Rio de Janeiro" e a lente Bairro filtra a
--      cidade nova pelo bairro errado.
--   3. "Somente leitura" vale também para pergunta, desapego e grupo novos. As
--      policies de INSERT aceitavam qualquer vínculo, inclusive o encerrado.
--   4. degrade_locality_origins() nunca foi agendada: sem ela o prazo passa e a
--      pessoa continua publicando na cidade de onde saiu.

create or replace function public.declare_locality_transfer(
  p_destination_locality_id uuid,
  p_term_date date
)
returns table (
  current_locality_id uuid,
  leaving_locality_id uuid,
  leaving_at date
)
language plpgsql
security definer
set search_path = ''
as $func$
declare
  v_user_id uuid := auth.uid();
  v_current_id uuid;
begin
  if v_user_id is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  -- SEC-014/A2: conta suspensa ou com exclusão pedida não declara transferência.
  if private.account_unavailable(v_user_id) then
    raise exception 'account unavailable' using errcode = '42501';
  end if;

  if p_term_date is null
     or p_term_date < current_date
     or p_term_date > current_date + 180
  then
    raise exception 'term date out of range' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.localities where id = p_destination_locality_id
  ) then
    raise exception 'destination not in catalog' using errcode = '23514';
  end if;

  select locality_id into v_current_id
    from public.locality_memberships
    where user_id = v_user_id and kind = 'current'
    limit 1;

  if v_current_id is null then
    raise exception 'no current locality to leave' using errcode = '23514';
  end if;

  if v_current_id = p_destination_locality_id then
    raise exception 'destination equals current' using errcode = '23514';
  end if;

  update public.locality_memberships
    set kind = 'leaving', leaving_at = p_term_date, access = 'active'
    where user_id = v_user_id and kind = 'current';

  insert into public.locality_memberships (user_id, locality_id, kind, access)
    values (v_user_id, p_destination_locality_id, 'current', 'active');

  update public.profiles
    set neighborhood = null, show_neighborhood = false
    where user_id = v_user_id and neighborhood is not null;

  return query
    select
      p_destination_locality_id,
      v_current_id,
      p_term_date;
end;
$func$;

-- ── Cidade antiga encerrada: lê, mas não publica ────────────────────────────

alter policy listings_insert_owner on public.listings
with check (
  owner_user_id = (select auth.uid())
  and not public.is_account_suspended((select auth.uid()))
  and not private.account_deletion_requested((select auth.uid()))
  and (community_id is null or private.is_community_member(community_id))
  and (locality_id is null or private.is_active_locality_member(locality_id))
);

-- O dono continua cuidando do anúncio que já estava na cidade antiga (pausar,
-- vender, corrigir). O que não pode é levar um anúncio para ela por UPDATE.
create function private.guard_listing_locality_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and new.locality_id is not null
     and not private.is_active_locality_member(new.locality_id)
  then
    raise exception 'locality is read only' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_listing_locality_change()
  from public, anon, authenticated;

create trigger guard_listing_locality_change
before update of locality_id on public.listings
for each row
when (new.locality_id is distinct from old.locality_id)
execute function private.guard_listing_locality_change();

alter policy recommendation_requests_insert_locality on public.recommendation_requests
with check (
  author_id = (select auth.uid())
  and not public.is_account_suspended((select auth.uid()))
  and (
    (
      locality_id is not null
      and group_id is null
      and private.is_active_locality_member(locality_id)
    )
    or (
      locality_id is null
      and group_id is not null
      and private.is_group_member(group_id)
    )
    or (
      locality_id is not null
      and group_id is not null
      and private.is_active_locality_member(locality_id)
      and private.is_group_member(group_id)
      and exists (
        select 1
        from public.groups g
        where g.id = recommendation_requests.group_id
          and g.visibility = 'public'
          and g.is_deleted = false
          and g.locality_id = recommendation_requests.locality_id
      )
    )
  )
);

alter policy groups_insert_verified_member on public.groups
with check (
  private.is_verified_locality_member(locality_id)
  and private.is_active_locality_member(locality_id)
  and created_by = (select auth.uid())
  and owner_user_id = (select auth.uid())
);

-- ── O prazo passa a valer ───────────────────────────────────────────────────
-- 05:20 UTC: o último dia já terminou em todos os fusos do Brasil.

select cron.schedule(
  'bivaque-locality-origins-degrade',
  '20 5 * * *',
  'select public.degrade_locality_origins()'
);
