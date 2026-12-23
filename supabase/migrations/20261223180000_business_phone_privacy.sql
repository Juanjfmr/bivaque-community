-- Revisão de segurança do contato do negócio (só servidor e banco):
--   1. a unicidade do telefone vale só para o contato público de ficha ativa:
--      número privado não bloqueia nem revela outra ficha;
--   2. `set_member_business_contact` limita as trocas de telefone por conta em
--      24 h, sem gastar cota quando o valor se repete e sem barrar ocultar nem
--      apagar;
--   3. quem perdeu o nível 2 ainda consegue ocultar ou apagar o próprio
--      telefone pela via de redução de exposição do gatilho de nível 2;
--   4. ficha apagada (`is_deleted`) é recusada pela RPC.
--
-- A assinatura de `set_member_business_contact` não muda; os tipos gerados
-- continuam os mesmos.

-- ── 1. Unicidade só do telefone público de ficha ativa ──────────────────────

drop index if exists public.provider_profiles_contact_phone_active_uq;

create unique index provider_profiles_contact_phone_active_uq
  on public.provider_profiles (contact_phone)
  where contact_phone is not null
    and contact_is_public = true
    and is_deleted = false;

-- ── 2. Cota de trocas de telefone por conta ─────────────────────────────────

-- Uma linha por troca aceita de número (valor novo não nulo e diferente do
-- atual). A contagem em 24 h é a cota; repetir o mesmo valor, ocultar ou apagar
-- não entram na tabela nem passam pela checagem.
create table private.member_contact_phone_changes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  changed_at timestamptz not null default now()
);

create index member_contact_phone_changes_user_idx
  on private.member_contact_phone_changes (user_id, changed_at desc);

alter table private.member_contact_phone_changes enable row level security;
alter table private.member_contact_phone_changes force row level security;
revoke all on table private.member_contact_phone_changes
  from public, anon, authenticated, service_role;

-- ── 3. Nível 2: redução de exposição continua liberada ──────────────────────

create or replace function private.level_two_business() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.has_level_two() then return new; end if;
  if private.is_provider_account(auth.uid()) then return new; end if;
  if tg_op = 'UPDATE' then
    if new is not distinct from old then return new; end if;
    if tg_table_name = 'provider_catalog_items' then
      if new.photo_path is null
        and (pg_catalog.to_jsonb(new) - 'photo_path') = (pg_catalog.to_jsonb(old) - 'photo_path') then
        return new;
      end if;
    end if;
    if tg_table_name = 'provider_profiles' then
      if (new.is_deleted is not distinct from old.is_deleted or (new.is_deleted = true and old.is_deleted = false))
        and (pg_catalog.to_jsonb(new) - 'is_deleted' - 'updated_at') = (pg_catalog.to_jsonb(old) - 'is_deleted' - 'updated_at') then
        return new;
      end if;
      -- Só reduzir exposição do telefone: ocultar (contact_is_public false) ou
      -- apagar (contact_phone null), sem mexer em nenhuma outra coluna fora
      -- updated_at. Qualquer outra mudança continua exigindo nível 2.
      if (pg_catalog.to_jsonb(new) - 'contact_phone' - 'contact_is_public' - 'updated_at')
           = (pg_catalog.to_jsonb(old) - 'contact_phone' - 'contact_is_public' - 'updated_at')
        and (new.contact_is_public is not distinct from old.contact_is_public
             or new.contact_is_public = false)
        and (new.contact_phone is not distinct from old.contact_phone
             or new.contact_phone is null)
        and (new.contact_phone is not null or new.contact_is_public = false) then
        return new;
      end if;
    end if;
  end if;
  raise exception 'level_two_required' using errcode = '42501';
end $$;

revoke execute on function private.level_two_business()
  from public, anon, authenticated, service_role;

-- ── 4. RPC do membro: cota de trocas e recusa de ficha apagada ──────────────

create or replace function public.set_member_business_contact(
  p_provider_id uuid,
  p_contact_phone text,
  p_is_public boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_phone text;
  v_current_phone text;
begin
  if v_user_id is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.provider_accounts pa where pa.auth_user_id = v_user_id
  ) or not public.can_manage_provider_profile(p_provider_id) then
    raise exception 'only the active member owner may update this page'
      using errcode = '42501';
  end if;

  perform 1
    from public.locality_memberships lm
   where lm.user_id = v_user_id
     and lm.kind = 'current'
     and lm.access = 'active'
    for update;
  if not found then
    raise exception 'an active current locality membership is required'
      using errcode = '42501';
  end if;

  v_phone := private.phone_e164(p_contact_phone);

  select p.contact_phone
    into v_current_phone
    from public.provider_profiles p
   where p.id = p_provider_id
     and p.owner_user_id = v_user_id
     and not p.is_deleted
   for update;
  if not found then
    raise exception 'business page not found' using errcode = '42501';
  end if;

  -- Só a troca para outro número não nulo consome cota; repetir o mesmo valor,
  -- ocultar ou apagar nunca é barrado por ela.
  if v_phone is not null and v_phone is distinct from v_current_phone then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('member-business-contact:' || v_user_id::text, 0)
    );
    delete from private.member_contact_phone_changes
     where user_id = v_user_id
       and changed_at <= now() - interval '1 day';
    if (
      select count(*)
        from private.member_contact_phone_changes
       where user_id = v_user_id
         and changed_at > now() - interval '1 day'
    ) >= 5 then
      raise exception 'too many phone changes today' using errcode = '54000';
    end if;
    insert into private.member_contact_phone_changes (user_id)
    values (v_user_id);
  end if;

  update public.provider_profiles
     set contact_phone = v_phone,
         contact_is_public = coalesce(p_is_public, false) and v_phone is not null
   where id = p_provider_id
     and owner_user_id = v_user_id
     and not is_deleted;

  if not found then
    raise exception 'business page not found' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.set_member_business_contact(uuid, text, boolean)
  from public, anon, service_role;
grant execute on function public.set_member_business_contact(uuid, text, boolean)
  to authenticated;
