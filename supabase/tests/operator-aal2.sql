begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('92000000-0000-4000-8000-000000000001', 'operator-mfa@example.invalid'),
  ('92000000-0000-4000-8000-000000000002', 'member-mfa@example.invalid');
insert into public.operators (auth_user_id)
values ('92000000-0000-4000-8000-000000000001');

insert into public.operator_actions (actor_id, action, target_type, target_id)
values ('92000000-0000-4000-8000-000000000001', 'synthetic_mfa_test', 'user',
  '92000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
select is(private.is_operator(), true, 'operador aal2 autorizado');
select is((select count(*)::int from public.operator_actions where action = 'synthetic_mfa_test'), 1, 'RLS aal2 le auditoria');
select is(private.is_operator('92000000-0000-4000-8000-000000000001'), true, 'sobrecarga aal2');
select set_config('request.jwt.claims', '{"aal":"aal1"}', true);
select is(private.is_operator(), false, 'operador aal1 recusado');
select is((select count(*)::int from public.operator_actions where action = 'synthetic_mfa_test'), 0, 'RLS aal1 oculta auditoria');
select is(private.is_operator('92000000-0000-4000-8000-000000000001'), false, 'sobrecarga nao burla aal1');
select set_config('request.jwt.claims', '{}', true);
select is(private.is_operator(), false, 'operador sem aal recusado');
select is((select count(*)::int from public.operator_actions where action = 'synthetic_mfa_test'), 0, 'RLS sem aal oculta auditoria');
select throws_ok($$select public.is_current_user_operator('92000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'authenticated nao acessa RPC de servico');
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
select set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000002', true);
select is(private.is_operator(), false, 'membro comum aal2 recusado');
select is((select count(*)::int from public.operator_actions where action = 'synthetic_mfa_test'), 0, 'RLS membro aal2 oculta auditoria');
reset role;
update public.operators set revoked_at = now() where auth_user_id = '92000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '92000000-0000-4000-8000-000000000001', true);
select is(private.is_operator(), false, 'operador revogado aal2 recusado');
set local role anon;
select throws_ok('select private.is_operator()', '42501', null, 'anon negado');
select throws_ok($$select private.is_operator('92000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'anon nao acessa sobrecarga');
reset role;
update public.operators set revoked_at = null where auth_user_id = '92000000-0000-4000-8000-000000000001';
set local role service_role;
select set_config('request.jwt.claims', '{}', true);
select is(public.is_current_user_operator('92000000-0000-4000-8000-000000000001'), true,
  'RPC de servico preservada sem JWT humano');
reset role;
select * from finish();
rollback;
