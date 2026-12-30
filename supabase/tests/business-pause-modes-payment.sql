begin;
create extension if not exists pgtap with schema extensions;
select plan(35);
\ir fixtures/foundation.inc

-- 001 é o dono (Manaus), 002 outro membro da cidade.
insert into public.provider_profiles (id, owner_user_id, display_name, category) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Negocio', 'alimentacao');
insert into public.provider_reach (provider_id, scope_type, scope_id, source) values
  ('30000000-0000-4000-8000-000000000001', 'locality', '00000000-0000-4000-8000-000000000001', 'free');
insert into private.member_confirmations (user_id, method) values
  ('10000000-0000-4000-8000-000000000001', 'document') on conflict do nothing;
create temp table hoje as
  select private.provider_today('30000000-0000-4000-8000-000000000001') as dia;
grant select on hoje to authenticated;

-- Privilégios
select ok(not has_column_privilege('authenticated', 'public.provider_profiles', 'closed_on', 'select'), 'app nao le o dia fechado');
select ok(not has_column_privilege('authenticated', 'public.provider_profiles', 'away_until', 'select'), 'app nao le a data de ferias');
select ok(has_column_privilege('authenticated', 'public.provider_profiles', 'service_modes', 'select'), 'app le como atende');
select ok(has_column_privilege('authenticated', 'public.provider_profiles', 'payment_methods', 'select'), 'app le o pagamento');
select ok(not has_function_privilege('anon', 'public.provider_pauses(uuid[])', 'execute'), 'anonimo nao le pausas');
select ok(not has_function_privilege('anon', 'public.set_business_away(uuid, date)', 'execute'), 'anonimo nao escreve');
select ok(not has_function_privilege('service_role', 'public.set_business_closed_today(uuid, boolean)', 'execute'), 'servico nao escreve pausa');
select ok(not has_function_privilege('authenticated', 'private.assert_business_page_owner(uuid)', 'execute'), 'trava fica interna');
select ok(not has_function_privilege('authenticated', 'private.provider_today(uuid)', 'execute'), 'fuso fica interno');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.provider_profiles'::regclass), 'RLS segue habilitada e forcada');
select is((select dia from hoje), (now() at time zone 'America/Manaus')::date, 'o dia e o da cidade do negocio');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

-- Dono
select lives_ok($$select public.set_business_closed_today('30000000-0000-4000-8000-000000000001', true)$$, 'dono avisa que hoje nao atende');
select results_eq($$select closed_today, back_on from public.provider_pauses(array['30000000-0000-4000-8000-000000000001']::uuid[])$$, $$values (true, null::date)$$, 'dono ve a pausa de hoje');
select lives_ok($$select public.set_business_away('30000000-0000-4000-8000-000000000001', (select dia + 10 from hoje))$$, 'dono marca ferias');
select throws_ok($$select public.set_business_away('30000000-0000-4000-8000-000000000001', (select dia from hoje))$$, '22023', 'invalid business pause', 'volta hoje e recusada');
select throws_ok($$select public.set_business_away('30000000-0000-4000-8000-000000000001', (select dia + 181 from hoje))$$, '22023', 'invalid business pause', 'volta longe demais e recusada');
select throws_ok($$select public.set_business_closed_today('30000000-0000-4000-8000-000000000001', null)$$, '22023', 'invalid business pause', 'nulo e recusado');
select lives_ok($$select public.set_business_service_options('30000000-0000-4000-8000-000000000001', array['retirada','entrega','entrega'], null)$$, 'dono grava como atende');
select lives_ok($$select public.set_business_service_options('30000000-0000-4000-8000-000000000001', null, array['pix','dinheiro'])$$, 'dono grava o pagamento');
select results_eq($$select service_modes, payment_methods from public.provider_profiles where id = '30000000-0000-4000-8000-000000000001'$$, $$values (array['entrega','retirada'], array['dinheiro','pix'])$$, 'cada lista grava so a sua, sem repetir');
select throws_ok($$select public.set_business_service_options('30000000-0000-4000-8000-000000000001', null, array['chave pix 123'])$$, '23514', null, 'pagamento fora da lista e recusado');
select throws_ok($$select public.set_business_service_options('30000000-0000-4000-8000-000000000001', array['tele'], null)$$, '23514', null, 'modo fora da lista e recusado');

-- Outro membro da cidade: lê, não escreve
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select results_eq($$select closed_today, back_on from public.provider_pauses(array['30000000-0000-4000-8000-000000000001']::uuid[])$$, $$select true, dia + 10 from hoje$$, 'membro da cidade ve a pausa vigente');
select throws_ok($$select closed_on from public.provider_profiles$$, '42501', null, 'membro nao le a data crua');
select throws_ok($$select public.set_business_closed_today('30000000-0000-4000-8000-000000000001', false)$$, '42501', 'only the owner may update this page', 'outro membro nao mexe na pausa');
select throws_ok($$select public.set_business_away('30000000-0000-4000-8000-000000000001', null)$$, '42501', 'only the owner may update this page', 'outro membro nao mexe nas ferias');
select throws_ok($$select public.set_business_service_options('30000000-0000-4000-8000-000000000001', '{}', '{}')$$, '42501', 'only the owner may update this page', 'outro membro nao mexe nas listas');

-- Sem sessão
select set_config('request.jwt.claim.sub', '', true);
select is_empty($$select * from public.provider_pauses(array['30000000-0000-4000-8000-000000000001']::uuid[])$$, 'sem sessao nao le');
select throws_ok($$select public.set_business_closed_today('30000000-0000-4000-8000-000000000001', true)$$, '28000', 'unauthenticated', 'sem sessao nao escreve');

-- Pausa vencida não sai
reset role;
update public.provider_profiles set closed_on = (select dia - 1 from hoje), away_until = (select dia - 1 from hoje)
 where id = '30000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is_empty($$select * from public.provider_pauses(array['30000000-0000-4000-8000-000000000001']::uuid[])$$, 'pausa vencida nao aparece nem para o dono');

-- Fora do alcance
reset role;
update public.provider_profiles set closed_on = (select dia from hoje) where id = '30000000-0000-4000-8000-000000000001';
update public.provider_reach set active = false where provider_id = '30000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is_empty($$select * from public.provider_pauses(array['30000000-0000-4000-8000-000000000001']::uuid[])$$, 'ficha fora do alcance nao revela pausa');

-- Nível 1 e conta suspensa
reset role;
update public.provider_reach set active = true where provider_id = '30000000-0000-4000-8000-000000000001';
delete from private.member_confirmations where user_id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select throws_ok($$select public.set_business_service_options('30000000-0000-4000-8000-000000000001', null, array['pix'])$$, '42501', 'level_two_required', 'nivel 1 nao edita');
reset role;
insert into private.member_confirmations (user_id, method) values ('10000000-0000-4000-8000-000000000001', 'document');
insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000001');
set local role authenticated;
select throws_ok($$select public.set_business_closed_today('30000000-0000-4000-8000-000000000001', false)$$, '42501', 'account cannot write content', 'conta suspensa nao escreve');
reset role;
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000001';
update public.provider_profiles set is_deleted = true where id = '30000000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$select public.set_business_closed_today('30000000-0000-4000-8000-000000000001', true)$$, '42501', 'only the owner may update this page', 'ficha apagada nao se edita');
select is_empty($$select * from public.provider_pauses(array['30000000-0000-4000-8000-000000000001']::uuid[])$$, 'ficha apagada nao revela pausa');

select * from finish();
rollback;
