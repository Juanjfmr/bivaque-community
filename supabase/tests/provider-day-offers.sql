-- "O que tem hoje": quem publica, quem lê, quando vence, denúncia e moderação.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
\ir fixtures/foundation.inc

-- 001 é a dona (Manaus), 002 e 004 são da cidade, 003 de outra.
insert into public.provider_profiles (id, owner_user_id, display_name, category, neighborhoods_served) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Doce Aroma', 'alimentacao', array['Flores']);
insert into public.provider_reach (provider_id, scope_type, scope_id, source) values
  ('30000000-0000-4000-8000-000000000001', 'locality', '00000000-0000-4000-8000-000000000001', 'free');
insert into private.member_confirmations (user_id, method) values
  ('10000000-0000-4000-8000-000000000001', 'document') on conflict do nothing;
insert into public.operators(auth_user_id) values ('10000000-0000-4000-8000-000000000004');

create function pg_temp.agir(p_pessoa text)
returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub',
    case when p_pessoa = 'anon' then '' else '10000000-0000-4000-8000-0000000000' || p_pessoa end, true);
  perform set_config('request.jwt.claim.role', case when p_pessoa = 'anon' then 'anon' else 'authenticated' end, true);
  if p_pessoa = 'anon' then set local role anon; else set local role authenticated; end if;
end;
$$;
create function pg_temp.negocio() returns uuid language sql immutable as
$$ select '30000000-0000-4000-8000-000000000001'::uuid $$;
create function pg_temp.publicar(p_texto text, p_preco text default null) returns uuid language sql as
$$ select public.publish_day_offer(pg_temp.negocio(), p_texto, p_preco) $$;
create function pg_temp.hoje(p_cidade integer default 1) returns text language sql as $$
  select string_agg(concat_ws('|', display_name, neighborhood, body, price_text, mine), ';')
  from public.list_day_offers(('00000000-0000-4000-8000-00000000000' || p_cidade)::uuid)
  where provider_id = pg_temp.negocio()
$$;
create function pg_temp.denunciar(p_oferta uuid) returns void language sql as $$
  insert into public.reports(reporter_user_id, target_type, target_id, reason)
  values (auth.uid(), 'provider_day_offer', p_oferta, 'Informação enganosa')
$$;

-- ── privilégios ─────────────────────────────────────────────────────────────
select ok((select relrowsecurity and relforcerowsecurity from pg_class
  where oid = 'public.provider_day_offers'::regclass), 'RLS habilitada e forcada');
select ok(not has_table_privilege('authenticated', 'public.provider_day_offers', 'insert, update, delete'), 'app nao escreve direto');
select ok(not has_any_column_privilege('anon', 'public.provider_day_offers', 'select'), 'anonimo nao le a tabela');
select ok(not has_column_privilege('authenticated', 'public.provider_day_offers', 'is_deleted', 'select'), 'app nao le a marca da moderacao');
select ok(not has_table_privilege('service_role', 'public.provider_day_offers', 'insert, update, delete'), 'servico so le');
select ok(not has_function_privilege('service_role', 'public.publish_day_offer(uuid, text, text)', 'execute'), 'servico nao publica');
select pg_temp.agir('anon');
select throws_ok($$ select pg_temp.hoje() $$, '42501', null, 'anonimo nao le a lista');
select throws_ok($$ select pg_temp.publicar('Bolo de pote') $$, '42501', null, 'anonimo nao publica');

-- ── a dona publica ──────────────────────────────────────────────────────────
select pg_temp.agir('01');
select is_empty($$ select * from public.read_own_day_offer(pg_temp.negocio()) $$, 'comeca sem oferta');
select lives_ok($$ select set_config('test.oferta', pg_temp.publicar('  Bolo de pote  ', ' R$ 12 ')::text, true) $$, 'dona publica');
select results_eq($$ select body, price_text, live from public.read_own_day_offer(pg_temp.negocio()) $$,
  $$ values ('Bolo de pote', 'R$ 12', true) $$, 'texto limpo e no ar');
select is(pg_temp.hoje(), 'Doce Aroma|Flores|Bolo de pote|R$ 12|t', 'a dona ve a propria');
select throws_ok($$ select pg_temp.publicar('Bolo') $$, '23514', null, 'texto curto demais');
select throws_ok($$ select pg_temp.publicar(repeat('a', 81)) $$, '23514', null, 'texto longo demais');
select throws_ok($$ select pg_temp.publicar('Bolo de pote, chame (92) 98111-0001') $$, '23514', null, 'telefone no texto');
select throws_ok($$ select pg_temp.publicar('Bolo de pote', '9 8 1 1 1 0 0 0 1') $$, '23514', null, 'telefone no preco');
select throws_ok($$ select pg_temp.publicar('Bolo de pote 9811', '10001') $$, '23514', null, 'telefone dividido entre os campos');
select is(pg_temp.hoje(), 'Doce Aroma|Flores|Bolo de pote|R$ 12|t', 'recusa nao tira a que estava no ar');

-- ── quem lê ─────────────────────────────────────────────────────────────────
select pg_temp.agir('02');
select is(pg_temp.hoje(), 'Doce Aroma|Flores|Bolo de pote|R$ 12|f', 'membro da cidade ve');
select is((select count(*) from public.provider_day_offers), 1::bigint, 'a RLS deixa ler a que esta no ar');
select throws_ok($$ select is_deleted from public.provider_day_offers $$, '42501', null, 'coluna interna recusada');
select throws_ok($$ select pg_temp.publicar('Oferta de outra pessoa') $$, '42501', null, 'outro membro nao publica');
select throws_ok($$ select public.withdraw_day_offer(pg_temp.negocio()) $$, '42501', null, 'outro membro nao retira');
select throws_ok($$ select * from public.read_own_day_offer(pg_temp.negocio()) $$, '42501', null, 'outro membro nao le a do dono');
select pg_temp.agir('03');
select is(pg_temp.hoje(), null, 'outra cidade nao ve');
select is_empty($$ select id from public.provider_day_offers $$, 'nem direto na tabela');
select throws_ok($$ select pg_temp.denunciar(current_setting('test.oferta')::uuid) $$, '42501', null, 'outra cidade nao denuncia');

reset role;
insert into public.dm_blocks(blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
select pg_temp.agir('02');
select is(pg_temp.hoje(), null, 'quem bloqueou a dona nao ve');
reset role;
delete from public.dm_blocks where blocker_user_id = '10000000-0000-4000-8000-000000000002';

-- ── trocar, retirar e vencer ────────────────────────────────────────────────
select pg_temp.agir('01');
select lives_ok($$ select pg_temp.publicar('Empada de frango') $$, 'publicar de novo troca');
select is(pg_temp.hoje(), 'Doce Aroma|Flores|Empada de frango|t', 'uma so no ar');
select lives_ok($$ select public.withdraw_day_offer(pg_temp.negocio()) $$, 'dona retira');
select is(pg_temp.hoje(), null, 'saiu do ar');
select results_eq($$ select body, live from public.read_own_day_offer(pg_temp.negocio()) $$,
  $$ values ('Empada de frango', false) $$, 'a ultima fica para repetir');
select lives_ok($$ select set_config('test.oferta', pg_temp.publicar('Empada de frango')::text, true) $$, 'repete');
reset role;
update public.provider_day_offers set offer_day = offer_day - 1 where not withdrawn;
select pg_temp.agir('02');
select is(pg_temp.hoje(), null, 'no dia seguinte ninguem ve');
select throws_ok($$ select pg_temp.denunciar(current_setting('test.oferta')::uuid) $$, '42501', null, 'vencida nao se denuncia');
reset role;
update public.provider_day_offers set offer_day = offer_day + 1 where not withdrawn;

-- ── denúncia e moderação ────────────────────────────────────────────────────
select pg_temp.agir('01');
select throws_ok($$ select pg_temp.denunciar(current_setting('test.oferta')::uuid) $$, 'P0001', 'cannot report your own content', 'dona nao denuncia a propria');
select pg_temp.agir('02');
select lives_ok($$ select pg_temp.denunciar(current_setting('test.oferta')::uuid) $$, 'membro da cidade denuncia');
reset role;
select results_eq($$ select target_excerpt, target_author_name from public.list_open_reports() where target_type::text = 'provider_day_offer' $$,
  $$ values ('Empada de frango', 'Member One') $$, 'operador ve o texto e de quem e');
create function pg_temp.decidir(p_operador text) returns void language sql as $$
  select public.resolve_report((select id from public.reports
    where target_type::text = 'provider_day_offer' and status = 'open'),
    ('10000000-0000-4000-8000-0000000000' || p_operador)::uuid, 'hide', null)
$$;
select throws_ok($$ select pg_temp.decidir('02') $$, '42501', 'forbidden', 'quem nao e operador nao decide');
select lives_ok($$ select pg_temp.decidir('04') $$, 'operador oculta');
select pg_temp.agir('02');
select is(pg_temp.hoje(), null, 'oferta ocultada some');
select pg_temp.agir('01');
select throws_ok($$ select pg_temp.publicar('Empada de novo') $$, '42501', null, 'nao republica no mesmo dia');

-- ── limite por dia e nível 2 ────────────────────────────────────────────────
reset role;
delete from public.provider_day_offers;
select pg_temp.agir('01');
select lives_ok($$ select pg_temp.publicar('Bolo numero ' || n) from generate_series(1, 10) n $$, 'dez no dia passam');
select throws_ok($$ select pg_temp.publicar('Bolo numero onze') $$, 'P0001', null, 'a decima primeira nao');
reset role;
delete from public.provider_day_offers;
delete from private.member_confirmations where user_id = '10000000-0000-4000-8000-000000000001';
select pg_temp.agir('01');
select throws_ok($$ select pg_temp.publicar('Bolo de pote') $$, null, null, 'sem nivel 2 nao publica');

select * from finish();
rollback;
