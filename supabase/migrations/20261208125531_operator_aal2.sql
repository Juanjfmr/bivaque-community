-- PAINEL-001: RLS exige o segundo fator; RPC de servico permanece restrita.
create or replace function private.is_operator()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
    and exists (
      select 1 from public.operators
      where auth_user_id = (select auth.uid()) and revoked_at is null
    );
$$;

-- A sobrecarga autenticada tambem nao pode contornar o segundo fator.
create or replace function private.is_operator(target_user_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
    and exists (
      select 1 from public.operators
      where auth_user_id = target_user_id and revoked_at is null
    );
$$;

revoke all on function private.is_operator() from public, anon;
revoke all on function private.is_operator(uuid) from public, anon;
grant execute on function private.is_operator() to authenticated;
grant execute on function private.is_operator(uuid) to authenticated;
-- is_current_user_operator(uuid) continua exclusiva de service_role.
