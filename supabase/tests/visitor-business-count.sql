-- Quantidade de negócios antes da conta: só um inteiro, só para o servidor, com limite.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

\ir fixtures/foundation.inc

create function pg_temp.contar(p_need text, p_ibge text default '9999999')
returns integer language sql as $$ select private.count_city_businesses(p_ibge, p_need) $$;
create function pg_temp.pedir(p_ip text, p_ip_max integer default 2, p_global_max integer default 3)
returns integer language sql as $$
  select public.count_businesses_for_visitor(
    '9999999', 'comida', repeat(p_ip, 64), p_ip_max, 600, repeat('f', 64), p_global_max, 3600)
$$;
create function pg_temp.ficha(p_n integer, p_nome text, p_categoria public.provider_category, p_bio text default null)
returns void language sql as $$
  insert into public.provider_profiles(id, display_name, category, bio, listing_source, contact_phone, contact_is_public)
  values (('90000000-0000-4000-8000-00000000000' || p_n)::uuid, p_nome, p_categoria, p_bio,
    'seed_whatsapp', '+559298111000' || p_n, true);
  insert into public.provider_reach(provider_id, scope_type, scope_id, source, active)
  values (('90000000-0000-4000-8000-00000000000' || p_n)::uuid, 'locality',
    '00000000-0000-4000-8000-000000000002', 'free', true);
$$;

-- ── privilégios ─────────────────────────────────────────────────────────────
select ok((select relrowsecurity and relforcerowsecurity from pg_class
  where oid = 'private.visitor_count_limits'::regclass), 'RLS do limitador habilitada e forcada');
select is(has_table_privilege('service_role', 'private.visitor_count_limits', 'SELECT'), false,
  'servidor nao le os contadores');
select is(has_function_privilege('anon',
  'public.count_businesses_for_visitor(text, text, text, integer, integer, text, integer, integer)', 'EXECUTE'),
  false, 'anonimo nao chama direto, sem o limite da rota');
select is(has_function_privilege('authenticated',
  'public.count_businesses_for_visitor(text, text, text, integer, integer, text, integer, integer)', 'EXECUTE'),
  false, 'membro nao chama direto');
select is(has_function_privilege('service_role',
  'public.count_businesses_for_visitor(text, text, text, integer, integer, text, integer, integer)', 'EXECUTE'),
  true, 'servidor chama');
select is(has_function_privilege('service_role', 'private.count_city_businesses(text, text)', 'EXECUTE'),
  false, 'servidor so conta passando pelo limite');
select is(pg_get_function_result(
  'public.count_businesses_for_visitor(text, text, text, integer, integer, text, integer, integer)'::regprocedure),
  'integer', 'sai so um numero');

-- ── o que conta ─────────────────────────────────────────────────────────────
select is(pg_temp.contar('comida'), 0, 'cidade sem negocio conta zero');
select pg_temp.ficha(1, 'Bolos da fixture', 'alimentacao');
select pg_temp.ficha(2, 'Marmitas da fixture', 'alimentacao');
select pg_temp.ficha(3, 'Diarista da fixture', 'casa_e_reformas');
select pg_temp.ficha(4, 'Eletrica da fixture', 'casa_e_reformas', 'Segmento: Obras. Faxina depois da obra');
select pg_temp.ficha(5, 'Pintura da fixture', 'casa_e_reformas');
select is(pg_temp.contar('comida'), 2, 'conta a categoria do atalho');
select is(pg_temp.contar('conserto'), 3, 'conserto conta a categoria inteira');
select is(pg_temp.contar('faxina'), 2, 'faxina conta so quem fala de faxina ou diarista');
select is(pg_temp.contar('comida', '0000000'), 0, 'cidade desconhecida conta zero');
select lives_ok($$ select pg_temp.contar(n) from unnest(
  array['aparelho', 'beleza', 'comida', 'conserto', 'faxina', 'festa', 'frete']) n $$, 'todos os atalhos contam');
select throws_ok($$ select pg_temp.contar('Bolos da fixture') $$, '22023', null, 'texto livre e recusado');
select throws_ok($$ select pg_temp.contar(null) $$, '22023', null, 'pedido vazio e recusado');

-- Ficha de membro que ainda mora na cidade conta; a de quem saiu, não.
insert into public.provider_profiles(id, owner_user_id, display_name, category) values
  ('90000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000003', 'Ficha do membro', 'alimentacao'),
  ('90000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000004', 'Ficha de quem saiu', 'alimentacao');
insert into public.provider_reach(provider_id, scope_type, scope_id, source, active) values
  ('90000000-0000-4000-8000-000000000006', 'locality', '00000000-0000-4000-8000-000000000002', 'free', true),
  ('90000000-0000-4000-8000-000000000007', 'locality', '00000000-0000-4000-8000-000000000002', 'free', true);
select is(pg_temp.contar('comida'), 3, 'ficha de membro da cidade conta, a de quem saiu nao');

-- O número é o que um membro novo lê sob a RLS.
insert into auth.users(id, email) values ('10000000-0000-4000-8000-000000000007', 'recem-chegada@example.invalid');
insert into public.locality_memberships(user_id, locality_id) values
  ('10000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000007', true);
set local role authenticated;
select is((select count(*) from public.provider_profiles where category = 'alimentacao'), 3::bigint,
  'membro novo ve a mesma quantidade');
reset role;

update public.provider_profiles set is_deleted = true where id = '90000000-0000-4000-8000-000000000001';
insert into public.reports(reporter_user_id, target_type, target_id, reason, category) values
  ('10000000-0000-4000-8000-000000000003', 'provider_profile', '90000000-0000-4000-8000-000000000002',
   'Relato de seguranca', 'seguranca');
select is(pg_temp.contar('comida'), 1, 'apagado e relatado por seguranca saem da conta');

-- ── limite ──────────────────────────────────────────────────────────────────
select is(pg_temp.pedir('a'), 1, 'primeira passa');
select is(pg_temp.pedir('a'), 1, 'segunda passa');
select is(pg_temp.pedir('a'), null, 'terceira do mesmo IP nao recebe numero');
select is(pg_temp.pedir('b'), 1, 'outro IP passa: o barrado nao gastou o global');
select is(pg_temp.pedir('c'), null, 'teto global fecha');
update private.visitor_count_limits set window_start = now() - interval '2 hours';
select is(pg_temp.pedir('a'), 1, 'janela nova libera');
select throws_ok($$ select public.count_businesses_for_visitor(
  '9999999', 'comida', '203.0.113.9', 2, 600, repeat('f', 64), 3, 3600) $$,
  '22023', null, 'IP em claro e recusado');

select * from finish();
rollback;
