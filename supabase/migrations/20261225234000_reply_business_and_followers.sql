-- F04: a resposta pode citar um negócio e a pergunta mostra quantas famílias a
-- seguem. A citação é a marcação do ADR-20260925-pagina-do-negocio (D4); pelo ADR
-- 0001, a contagem da ficha passa a ser a união por família de quem indicou
-- direto e de quem citou em resposta.

-- ── 1. o negócio citado ─────────────────────────────────────────────────────
-- Entra só no INSERT: o grant de UPDATE da autoria continua restrito a `body`.

alter table public.recommendation_replies
  add column provider_id uuid references public.provider_profiles (id) on delete set null;

create index recommendation_replies_provider_idx
  on public.recommendation_replies (provider_id)
  where provider_id is not null;

-- As mesmas regras da indicação direta: membro ativo da cidade da pergunta, ficha
-- visível nessa cidade, nunca a própria ficha nem a da família, e nunca depois de
-- a moderação remover a indicação dessa família.
create function private.can_cite_provider(p_request_id uuid, p_provider_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.recommendation_requests q
    left join public.groups g on g.id = q.group_id
    cross join lateral (select coalesce(q.locality_id, g.locality_id) as id) city
    where q.id = p_request_id
      and not q.is_deleted
      and private.provider_referral_locality(p_provider_id) = city.id
      and private.may_write_provider_referral(p_provider_id, city.id)
      and private.provider_referral_restriction(
        p_provider_id, private.family_key((select auth.uid()))
      ) is not true
      and p_provider_id not in (select public.hidden_provider_ids())
  );
$$;

revoke all on function private.can_cite_provider(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.can_cite_provider(uuid, uuid) to authenticated;

-- Restritiva: soma à policy de responder, sem reescrever quem pode responder.
create policy recommendation_replies_citacao_insert
on public.recommendation_replies
as restrictive
for insert
to authenticated
with check (provider_id is null or private.can_cite_provider(request_id, provider_id));

-- ── 2. a leitura do cartão ──────────────────────────────────────────────────
-- SECURITY INVOKER: só devolve resposta e ficha que a RLS já deixa ler. Ficha fora
-- do alcance, oculta por relato de segurança ou de quem o leitor bloqueou volta
-- sem nome, e a tela diz que o negócio não está disponível. Nunca devolve telefone.
create function public.list_reply_businesses(p_request_id uuid)
returns table (
  reply_id uuid,
  provider_id uuid,
  display_name text,
  category public.provider_category
)
language sql
stable
security invoker
set search_path = ''
as $$
  select y.id, p.id, p.display_name, p.category
  from public.recommendation_replies y
  left join public.provider_profiles p
    on p.id = y.provider_id
   and not p.is_deleted
   and p.id not in (select public.hidden_provider_ids())
   and not exists (
     select 1 from public.dm_blocks b
     where b.blocker_user_id = (select auth.uid())
       and b.blocked_user_id = p.owner_user_id
   )
  where y.request_id = p_request_id
    and y.provider_id is not null;
$$;

revoke all on function public.list_reply_businesses(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.list_reply_businesses(uuid) to authenticated;

-- ── 3. quantas famílias seguem ──────────────────────────────────────────────
-- Só o número. A família de quem perguntou não conta, nem conta em exclusão. O
-- bloqueio não filtra: a diferença diria quem segue. Sem acesso à pergunta, nenhuma linha.
create function public.count_question_followers(p_request_ids uuid[])
returns table (request_id uuid, total integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if cardinality(p_request_ids) > 100 then
    raise exception 'too many questions' using errcode = '22023';
  end if;

  return query
  select q.id, (
    select count(distinct f.id)
    from public.recommendation_saves s
    cross join lateral (select private.family_key(s.user_id) as id) f
    where s.request_id = q.id
      and not private.account_deletion_requested(s.user_id)
      and f.id is distinct from private.family_key(q.author_id)
  )::integer
  from public.recommendation_requests q
  where q.id = any(p_request_ids)
    and not q.is_deleted
    and (select auth.uid()) is not null
    and (
      q.author_id = (select auth.uid())
      or (q.locality_id is not null and private.can_see_locality_recommendation(q.locality_id))
      or (q.group_id is not null and private.is_group_member(q.group_id))
    );
end;
$$;

revoke all on function public.count_question_followers(uuid[])
  from public, anon, authenticated, service_role;
grant execute on function public.count_question_followers(uuid[]) to authenticated;

-- ── 4. a contagem da ficha vira união por família ───────────────────────────
-- Citação feita só dentro de grupo fica fora: o número é lido pela cidade toda.
create function private.provider_indicating_families(p_provider_id uuid, p_locality_id uuid)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select r.family_id
  from private.active_provider_referrals r
  where r.provider_id = p_provider_id and r.locality_id = p_locality_id
  union
  select f.id
  from public.recommendation_replies y
  join public.recommendation_requests q on q.id = y.request_id
  join public.provider_profiles p on p.id = y.provider_id
  cross join lateral (select private.family_key(y.author_id) as id) f
  where y.provider_id = p_provider_id
    and q.locality_id = p_locality_id
    and not y.is_deleted
    and not q.is_deleted
    and not private.account_deletion_requested(y.author_id)
    and (p.owner_user_id is null or private.family_key(p.owner_user_id) <> f.id)
    and private.provider_referral_restriction(p_provider_id, f.id) is not true;
$$;

revoke all on function private.provider_indicating_families(uuid, uuid)
  from public, anon, authenticated, service_role;

-- Mesmos corpos de 20261223000000_provider_referrals.sql; só o total muda.
create or replace function public.read_provider_referrals(p_provider_id uuid, p_after uuid default null)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_city uuid := private.provider_referral_locality(p_provider_id);
  v_family uuid := private.family_key(auth.uid());
  v_may_write boolean := private.may_write_provider_referral(p_provider_id, v_city);
  v_removed boolean;
  v_result jsonb;
begin
  if v_city is null then raise exception 'business not found' using errcode = 'P0002'; end if;
  v_removed := private.provider_referral_restriction(p_provider_id, v_family);

  with active as materialized (
    select r.id, r.author_user_id, r.family_id
    from private.active_provider_referrals r
    where r.provider_id = p_provider_id and r.locality_id = v_city
  ), representatives as materialized (
    select distinct on (family_id) id from active order by family_id, id
  ), page as materialized (
    select id from representatives where p_after is null or id > p_after order by id limit 21
  ), shown as (
    select id from page order by id limit 20
  ), mine as (
    select id from active where author_user_id = auth.uid() order by id limit 1
  )
  select jsonb_build_object(
    'total', (select count(*) from private.provider_indicating_families(p_provider_id, v_city)),
    'situacao', case when exists (select 1 from mine) then 'minha'
      when exists (select 1 from active where family_id = v_family) then 'outra-da-familia'
      else 'nenhuma' end,
    'podeIndicar', v_may_write and v_removed is not true
      and not exists (select 1 from active where family_id = v_family),
    'podeEditar', v_may_write and exists (select 1 from mine),
    'podeEscreverNota', v_may_write and v_removed is null and (
      exists (select 1 from mine)
      or not exists (select 1 from active where family_id = v_family)
    ),
    'minhaIndicacao', (select private.own_provider_referral_payload(r)
      from mine join public.provider_referrals r using (id)),
    'indicacoes', coalesce((select jsonb_agg(private.provider_referral_payload(r) order by r.id)
      from shown join public.provider_referrals r using (id)), '[]'::jsonb),
    'proximo', case when (select count(*) from page) > 20
      then (select id from shown order by id desc limit 1) end
  ) into v_result;
  return v_result;
end;
$$;

create or replace function public.count_provider_referrals(p_provider_ids uuid[])
returns table (provider_id uuid, total integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if cardinality(p_provider_ids) > 100 then
    raise exception 'too many businesses' using errcode = '22023';
  end if;

  return query
  with scopes as materialized (
    select ids.id, private.provider_referral_locality(ids.id) as city
    from (select distinct id from unnest(p_provider_ids) as u(id)) ids
  )
  select s.id, (
    select count(*) from private.provider_indicating_families(s.id, s.city)
  )::integer
  from scopes s
  where s.city is not null;
end;
$$;
