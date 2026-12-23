-- F07 — o dono membro grava o telefone da própria página (contato e sua
-- visibilidade) sem abrir a policy `provider_profiles_update_owner`, que segue
-- exclusiva da conta de prestador. A leitura já separava dono e público em
-- `get_provider_contact_phones`; esta RPC fecha a escrita, com o mesmo molde de
-- `update_member_business_page` (20261118174716): sessão, veto de conta,
-- recusa de conta de prestador, dono, filiação atual ativa.
--
-- Grava só `contact_phone` e `contact_is_public`; público só com número e vazio
-- apaga. Os gatilhos de normalização/E.164, lock e supressão continuam valendo,
-- e o índice único de telefone ativo devolve 23505 (recusa genérica na rota).
--
-- Provado em supabase/tests/member-business-contact.sql.

create function public.set_member_business_contact(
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

  update public.provider_profiles
     set contact_phone = v_phone,
         contact_is_public = coalesce(p_is_public, false) and v_phone is not null
   where id = p_provider_id
     and owner_user_id = v_user_id;

  if not found then
    raise exception 'business page not found' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.set_member_business_contact(uuid, text, boolean)
  from public, anon, service_role;
grant execute on function public.set_member_business_contact(uuid, text, boolean)
  to authenticated;
