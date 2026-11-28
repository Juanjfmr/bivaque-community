-- FAMILIA-001 — fronteira do vínculo familiar aceito.
--
-- Prova, em banco descartável sem seed de desenvolvimento, os dois positivos
-- (titular e dependente), os negativos de convite pendente, revogado, expirado,
-- link removido e ausência, o 28000 sem identidade, os grants mínimos e a
-- separação de privilégios: public é invoker, private é definer, o schema
-- private segue fora da Data API e nenhuma tabela é exposta.

begin;

create extension if not exists pgtap with schema extensions;
select plan(24);

\ir fixtures/foundation.inc

-- Convite aceito: titular 001 -> dependente 002.
insert into private.family_invitations (
  id, inviter_user_id, token_digest, invitee_email_digest, status,
  accepted_by_user_id, accepted_at, expires_at
)
values (
  '60000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  decode(repeat('e1', 32), 'hex'),
  decode(repeat('e2', 32), 'hex'),
  'accepted',
  '10000000-0000-4000-8000-000000000002',
  now(),
  now() + interval '7 days'
);

insert into private.family_account_links (invitation_id, holder_user_id, family_user_id)
values (
  '60000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002'
);

-- Convite pendente (003), revogado (004) e expirado (005): nenhum gera link.
insert into private.family_invitations (
  id, inviter_user_id, token_digest, invitee_email_digest, status, expires_at
)
values (
  '60000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  decode(repeat('e3', 32), 'hex'),
  decode(repeat('e4', 32), 'hex'),
  'pending',
  now() + interval '7 days'
), (
  '60000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000001',
  decode(repeat('e5', 32), 'hex'),
  decode(repeat('e6', 32), 'hex'),
  'revoked',
  now() + interval '7 days'
), (
  '60000000-0000-4000-8000-000000000004',
  '10000000-0000-4000-8000-000000000001',
  decode(repeat('e7', 32), 'hex'),
  decode(repeat('e8', 32), 'hex'),
  'pending',
  now() - interval '1 day'
);

set local role authenticated;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is(
  public.familia_vinculo_aceito(),
  true,
  'titular com vínculo aceito responde true (positivo)'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is(
  public.familia_vinculo_aceito(),
  true,
  'pessoa vinculada com vínculo aceito responde true (positivo)'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select is(
  public.familia_vinculo_aceito(),
  false,
  'convite pendente, sem link, responde false (negativo)'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select is(
  public.familia_vinculo_aceito(),
  false,
  'convite revogado, sem link, responde false (negativo)'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
select is(
  public.familia_vinculo_aceito(),
  false,
  'convite expirado, sem link, responde false (negativo)'
);

reset role;

delete from private.family_account_links
where family_user_id = '10000000-0000-4000-8000-000000000002';

set local role authenticated;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

select is(
  public.familia_vinculo_aceito(),
  false,
  'vínculo removido deixa de contar, mesmo com convite aceito (negativo)'
);

reset role;

delete from private.family_invitations
where id = '60000000-0000-4000-8000-000000000001';

set local role authenticated;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is(
  public.familia_vinculo_aceito(),
  false,
  'sem vínculo nenhum responde false (negativo)'
);

select set_config('request.jwt.claim.sub', '', true);
select throws_ok(
  $$ select public.familia_vinculo_aceito() $$,
  '28000', null,
  'sem identidade recusa com 28000, não devolve false'
);

reset role;

set local role anon;
select throws_ok(
  $$ select public.familia_vinculo_aceito() $$,
  '42501', null,
  'anon não executa a RPC pública'
);

reset role;

set local role service_role;
select throws_ok(
  $$ select public.familia_vinculo_aceito() $$,
  '42501', null,
  'service_role não executa a RPC pública: não é identidade de ninguém'
);

reset role;

select is(
  has_function_privilege('authenticated', 'public.familia_vinculo_aceito()', 'EXECUTE'),
  true,
  'authenticated executa o wrapper público'
);

select is(
  has_function_privilege('anon', 'public.familia_vinculo_aceito()', 'EXECUTE'),
  false,
  'anon não tem execute no wrapper público'
);

select is(
  has_function_privilege('service_role', 'public.familia_vinculo_aceito()', 'EXECUTE'),
  false,
  'service_role não tem execute no wrapper público'
);

select is(
  has_function_privilege('public', 'public.familia_vinculo_aceito()', 'EXECUTE'),
  false,
  'public não tem execute no wrapper público'
);

select is(
  has_function_privilege('authenticated', 'private.familia_vinculo_aceito()', 'EXECUTE'),
  true,
  'authenticated executa a função private chamada pelo invoker'
);

select is(
  has_function_privilege('anon', 'private.familia_vinculo_aceito()', 'EXECUTE'),
  false,
  'anon não executa a função privilegiada'
);

select is(
  has_function_privilege('service_role', 'private.familia_vinculo_aceito()', 'EXECUTE'),
  false,
  'service_role não executa a função privilegiada'
);

select is(
  has_function_privilege('public', 'private.familia_vinculo_aceito()', 'EXECUTE'),
  false,
  'public não executa a função privilegiada'
);

select is(
  (
    select prosecdef
    from pg_proc
    where oid = 'public.familia_vinculo_aceito()'::regprocedure
  ),
  false,
  'o wrapper público é SECURITY INVOKER'
);

select is(
  (
    select prosecdef
    from pg_proc
    where oid = 'private.familia_vinculo_aceito()'::regprocedure
  ),
  true,
  'a função privada é SECURITY DEFINER'
);

select is(
  (
    select pronargs::integer
    from pg_proc
    where oid = 'public.familia_vinculo_aceito()'::regprocedure
  ),
  0,
  'o wrapper não recebe parâmetro: identidade só da sessão'
);

select is(
  has_schema_privilege('authenticated', 'private', 'USAGE'),
  true,
  'USAGE existente de private é preservado'
);

select is(
  has_schema_privilege('anon', 'private', 'USAGE'),
  false,
  'anon não alcança o schema private (fora da Data API)'
);

select is(
  has_table_privilege('authenticated', 'private.family_account_links', 'SELECT'),
  false,
  'clientes não leem a tabela de vínculo diretamente'
);

select * from finish();
rollback;
