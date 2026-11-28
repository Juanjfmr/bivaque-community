-- FAMILIA-001 — um booleano de vínculo familiar aceito, derivado da sessão.
--
-- O predicado privilegiado fica em `private`: esse schema não é exposto pela
-- Data API (config.toml só public e graphql_public) e o USAGE de authenticated
-- já existe desde 20260802000300 — não é concedido de novo. Nenhum grant de
-- tabela, policy, coluna ou função existente muda.
--
-- A leitura é só da própria pessoa: `auth.uid()` como titular OU dependente de
-- uma linha de `family_account_links`. A linha só nasce no aceite; convite
-- pendente, revogado ou expirado não gera linha. Sem sessão, 28000 — nunca
-- false por falta de identidade.
--
-- A superfície pública é um wrapper SECURITY INVOKER sem parâmetros: ele não
-- eleva privilégio e devolve só o booleano, sem nome, id ou e-mail de familiar.

create function private.familia_vinculo_aceito()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  return exists (
    select 1
    from private.family_account_links link
    where link.holder_user_id = v_user_id
       or link.family_user_id = v_user_id
  );
end;
$$;

revoke all on function private.familia_vinculo_aceito() from public;
revoke all on function private.familia_vinculo_aceito() from anon;
revoke all on function private.familia_vinculo_aceito() from authenticated;
revoke all on function private.familia_vinculo_aceito() from service_role;
grant execute on function private.familia_vinculo_aceito() to authenticated;

create function public.familia_vinculo_aceito()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.familia_vinculo_aceito();
$$;

revoke all on function public.familia_vinculo_aceito() from public;
revoke all on function public.familia_vinculo_aceito() from anon;
revoke all on function public.familia_vinculo_aceito() from service_role;
grant execute on function public.familia_vinculo_aceito() to authenticated;
