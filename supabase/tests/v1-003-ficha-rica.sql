-- V1-003 (R3): ficha de negócio rica. Horário e bairros atendidos só o dono muda, com o
-- veto de conta suspensa; as notas datadas da vizinhança ficam presas à cidade DO NEGÓCIO
-- (derivada no banco, nunca enviada pelo cliente), só membros dessa cidade leem e escrevem,
-- a leitura nunca devolve o autor, e nota de conta apagada ou com exclusão pedida some. A nota é
-- anônima também contra bloqueio (sem filtro de bloqueio: seria oráculo de autoria) e a defesa
-- é a denúncia, que o operador resolve ocultando a nota.
-- Correção: 20261130192135_v1_003_ficha_rica.sql.
-- Execução somente em Supabase LOCAL: fixtures de exemplo e rollback.
begin;
create extension if not exists pgtap with schema extensions;
select plan(147);

\ir fixtures/foundation.inc

-- Mesma probe do AUTHZ-006/007: executa como o chamador e desfaz sempre.
-- 1 = alterou linha; 0 = RLS ocultou a linha; -1 = SQLSTATE 42501.
create function pg_temp.authz_probe_mutation(p_sql text)
returns integer language plpgsql security invoker set search_path = ''
as $probe$
declare v_rows integer;
begin
  begin
    execute p_sql;
    get diagnostics v_rows = row_count;
    raise exception using errcode = 'ZX001', message = 'rollback authz probe';
  exception
    when sqlstate 'ZX001' then return v_rows;
    when insufficient_privilege then return -1;
  end;
end;
$probe$;

-- Troca o chamador: role authenticated com o sub pedido (ou anon, sem sub).
create function pg_temp.agir_como(p_uid text)
returns void language plpgsql
as $agir$
begin
  reset role;
  if p_uid = 'anon' then
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claim.role', 'anon', true);
    set local role anon;
  else
    perform set_config('request.jwt.claim.sub', p_uid, true);
    perform set_config('request.jwt.claim.role', 'authenticated', true);
    set local role authenticated;
  end if;
end;
$agir$;

-- Pessoas: u1 dona do negócio; u2 e u4 da mesma cidade; u3 de outra cidade; u6 prestador civil.
insert into auth.users (id, email)
values ('10000000-0000-4000-8000-000000000006', 'civil-provider@example.invalid');

select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select set_config(
  'test.negocio',
  public.create_member_business_page('Marmitas da Ju', 'alimentacao', 'Comida caseira')::text,
  true
);

-- ── Catálogo: colunas, RLS forçada, grants mínimos.
reset role;
select is((
  select count(*)::integer from information_schema.columns
  where table_schema = 'public' and table_name = 'provider_profiles'
    and column_name in ('opening_hours', 'neighborhoods_served')
), 2, 'provider_profiles ganha horario e bairros atendidos');
select ok((
  select c.relrowsecurity and c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'provider_neighbor_notes'
), 'notas com RLS habilitada e forcada');
select ok(
  not has_table_privilege('authenticated', 'public.provider_neighbor_notes', 'update')
  and not has_table_privilege('authenticated', 'public.provider_neighbor_notes', 'truncate')
  and not has_table_privilege('anon', 'public.provider_neighbor_notes', 'select')
  and not has_table_privilege('anon', 'public.provider_neighbor_notes', 'insert')
  and not has_table_privilege('authenticated', 'public.provider_neighbor_notes', 'delete'),
  'authenticated so tem select de colunas e insert de colunas (sem update nem delete); anon nada'
);
select ok(
  not has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'created_at', 'select')
  and not has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'author_deleted_at', 'select')
  and not has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'is_deleted', 'select')
  and has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'body', 'select')
  and has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'id', 'select'),
  'a hora exata da nota nao e lida pelo cliente (so o dia, pela RPC); sem colunas de moderacao');
select ok(
  not has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'author_user_id', 'select')
  and not has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'author_user_id', 'insert')
  and not has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'locality_id', 'insert')
  and has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'body', 'insert'),
  'autor e cidade da nota nao sao lidos nem enviados pelo cliente'
);
select ok(
  not has_function_privilege('authenticated', 'private.provider_locality_id(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.add_provider_neighbor_note(uuid,text)', 'execute')
  and has_function_privilege('authenticated', 'public.delete_my_provider_neighbor_note(uuid,uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.list_provider_neighbor_notes(uuid,integer,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.add_provider_neighbor_note(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.delete_my_provider_neighbor_note(uuid,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.list_provider_neighbor_notes(uuid,integer,uuid)', 'execute'),
  'o cliente nao executa a cidade do negocio; as 3 RPCs de nota so para authenticated'
);
select ok(
  (select not prosecdef from pg_proc where oid = 'public.add_provider_neighbor_note(uuid,text)'::regprocedure)
  and (select prosecdef from pg_proc where oid = 'public.delete_my_provider_neighbor_note(uuid,uuid)'::regprocedure)
  and (select position('pg_advisory_xact_lock' in prosrc) > 0
         from pg_proc where oid = 'private.provider_neighbor_notes_before_insert()'::regprocedure)
  and (select column_default like '%auth.uid()%' from information_schema.columns
        where table_schema = 'public' and table_name = 'provider_neighbor_notes'
          and column_name = 'author_user_id'),
  'escrita por RPC invoker, apagar por definer, lock por autor no gatilho, autor com default da sessao'
);
select is((
  select count(*)::integer
  from pg_policies
  where schemaname = 'public'
    and tablename = 'provider_neighbor_notes'
    and permissive = 'RESTRICTIVE'
    and policyname like '%\_veto\_conta\_%'
), 1, 'notas com veto restritivo de conta no insert (nao ha policy de delete: a remocao e a RPC)');

-- ── Horário e bairros: o dono grava, normalizado.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select lives_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid,
       E'  Seg a sex, 8h às 18h  ',
       array['  Centro ', 'centro', 'Flores   Novas', '', 'Flores Novas', 'Parque 10']
     ) $$,
  'dono grava horario e bairros pela RPC'
);
reset role;
select is(
  (select opening_hours from public.provider_profiles where id = current_setting('test.negocio')::uuid),
  'Seg a sex, 8h às 18h',
  'horario sai sem espacos nas pontas'
);
select is(
  (select neighborhoods_served from public.provider_profiles where id = current_setting('test.negocio')::uuid),
  array['Centro', 'Flores Novas', 'Parque 10'],
  'bairros normalizados: sem vazio, sem repetido, espaco simples'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is(
  (select opening_hours from public.provider_profiles where id = current_setting('test.negocio')::uuid),
  'Seg a sex, 8h às 18h',
  'membro da cidade le o horario na ficha'
);
select is(
  (select cardinality(neighborhoods_served) from public.provider_profiles where id = current_setting('test.negocio')::uuid),
  3,
  'membro da cidade le os bairros atendidos'
);

-- Não-dono não edita horário nem bairros.
select throws_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, 'Aberto 24h', array['Centro']
     ) $$,
  '42501', 'only the owner may update this page',
  'nao-dono da cidade nao edita horario nem bairros pela RPC'
);
select is(pg_temp.authz_probe_mutation($q$
  update public.provider_profiles set opening_hours = 'Aberto 24h'
  where id = current_setting('test.negocio')::uuid
$q$), 0, 'nao-dono nao edita o horario diretamente (RLS oculta a linha)');
select is(pg_temp.authz_probe_mutation($q$
  update public.provider_profiles set neighborhoods_served = array['Todos']
  where id = current_setting('test.negocio')::uuid
$q$), 0, 'nao-dono nao edita os bairros diretamente');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select throws_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, 'Aberto 24h', array['Centro']
     ) $$,
  '42501', 'only the owner may update this page',
  'membro de outra cidade nao edita horario nem bairros'
);
select is((
  select count(*)::integer from public.provider_profiles
  where id = current_setting('test.negocio')::uuid
), 0, 'membro de outra cidade nao ve a ficha');
select pg_temp.agir_como('anon');
select throws_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, 'Aberto 24h', array['Centro']
     ) $$,
  '42501', null,
  'anonimo nao executa a RPC de detalhes'
);

-- Limites: 240 caracteres, 20 bairros, 60 por bairro.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select lives_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, repeat('a', 240), array['Centro']
     ) $$,
  'horario de 240 caracteres passa'
);
select throws_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, repeat('a', 241), array['Centro']
     ) $$,
  '22023', 'invalid business page details',
  'horario de 241 caracteres e recusado'
);
select lives_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, null,
       (select array_agg('Bairro ' || g) from generate_series(1, 20) g)
     ) $$,
  '20 bairros passam'
);
select throws_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, null,
       (select array_agg('Bairro ' || g) from generate_series(1, 21) g)
     ) $$,
  '22023', 'invalid business page details',
  '21 bairros sao recusados'
);
select throws_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, null, array[repeat('b', 61)]
     ) $$,
  '22023', 'invalid business page details',
  'bairro de 61 caracteres e recusado'
);
select throws_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, 'Seg', array['Centro' || chr(7)]
     ) $$,
  '22023', 'invalid business page details',
  'bairro com caractere de controle e recusado'
);
select lives_ok(
  $$ select public.set_business_page_details(current_setting('test.negocio')::uuid, '   ', array[]::text[]) $$,
  'horario em branco e lista vazia limpam a ficha'
);
reset role;
select ok((
  select opening_hours is null and neighborhoods_served = '{}'
  from public.provider_profiles where id = current_setting('test.negocio')::uuid
), 'limpar grava nulo e lista vazia');

-- Prestador civil: UPDATE direto do dono e veto da conta suspensa.
insert into public.communities (id, locality_id, name, created_by, owner_user_id)
values (
  '70000000-0000-4000-8000-000000000009',
  '00000000-0000-4000-8000-000000000001',
  'Comunidade do prestador civil',
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001'
);
insert into public.provider_accounts (auth_user_id, invited_by, community_id, locality_id)
values (
  '10000000-0000-4000-8000-000000000006',
  '10000000-0000-4000-8000-000000000001',
  '70000000-0000-4000-8000-000000000009',
  '00000000-0000-4000-8000-000000000001'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000006');
insert into public.provider_profiles (owner_user_id, display_name, category)
values ('10000000-0000-4000-8000-000000000006', 'Prestador civil', 'assistencia_tecnica');
select is(pg_temp.authz_probe_mutation($q$
  update public.provider_profiles
  set opening_hours = 'Seg a sex', neighborhoods_served = array['Centro', ' Centro ']
  where owner_user_id = '10000000-0000-4000-8000-000000000006'
$q$), 1, 'prestador civil ativo edita horario e bairros diretamente (trigger normaliza)');
reset role;
insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000001'),
       ('10000000-0000-4000-8000-000000000006');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000006');
select ok(pg_temp.authz_probe_mutation($q$
  update public.provider_profiles set opening_hours = 'Edicao indevida'
  where owner_user_id = '10000000-0000-4000-8000-000000000006'
$q$) <= 0, 'prestador civil suspenso nao edita o horario');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select public.set_business_page_details(
       current_setting('test.negocio')::uuid, 'Edicao indevida', array['Centro']
     ) $$,
  '42501', 'account cannot write content',
  'dono suspenso nao edita horario nem bairros pela RPC'
);
reset role;
delete from public.profile_suspensions
where user_id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000006');

-- ── Preço de referência: o catálogo já existe; o dono grava, o membro lê.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
insert into public.provider_catalog_items (provider_id, title, price_cents)
values (current_setting('test.negocio')::uuid, 'Marmita do dia', 2590);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select price_cents from public.provider_catalog_items
  where provider_id = current_setting('test.negocio')::uuid
), 2590, 'membro da cidade le o preco de referencia');
select is(pg_temp.authz_probe_mutation($q$
  update public.provider_catalog_items set price_cents = 1
  where provider_id = current_setting('test.negocio')::uuid
$q$), 0, 'nao-dono nao muda o preco');

-- ── Notas da vizinhança: escrita por membro da cidade do negócio.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select (n.created_at = now())::text || n.body from public.add_provider_neighbor_note(
    current_setting('test.negocio')::uuid, '  Entrega rapida no Centro.  '
  ) n
), 'trueEntrega rapida no Centro.',
  'membro da cidade escreve nota pela RPC e recebe o texto aparado e o created_at da propria gravacao');
reset role;
select is((
  select locality_id from public.provider_neighbor_notes limit 1
), '00000000-0000-4000-8000-000000000001'::uuid, 'a cidade da nota e a do negocio, derivada no banco');
select is((
  select author_user_id from public.provider_neighbor_notes limit 1
), '10000000-0000-4000-8000-000000000002'::uuid, 'o autor e a sessao');

select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body, locality_id)
     values (current_setting('test.negocio')::uuid, 'Outra cidade.',
             '00000000-0000-4000-8000-000000000002') $$,
  '42501', null,
  'o cliente nao envia a cidade da nota'
);
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body, author_user_id)
     values (current_setting('test.negocio')::uuid, 'Em nome de outro.',
             '10000000-0000-4000-8000-000000000004') $$,
  '42501', null,
  'o cliente nao envia o autor da nota'
);
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values ('99999999-9999-4999-8999-999999999999', 'Negocio que nao existe.') $$,
  '42501', null,
  'nota em negocio inexistente e recusada sem diferenciar de invisivel'
);
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, 'ab') $$,
  '23514', null,
  'nota curta demais e recusada'
);
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, repeat('x', 501)) $$,
  '23514', null,
  'nota longa demais e recusada'
);
select throws_ok(
  $$ select * from public.add_provider_neighbor_note('99999999-9999-4999-8999-999999999999', 'Negocio que nao existe.') $$,
  '42501', 'business not found',
  'a RPC recusa negocio inexistente com business not found'
);
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'ab') $$,
  '23514', null,
  'a RPC recusa nota curta demais'
);

-- Leitura: autor nunca aparece.
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 1, 'membro da cidade le a nota');
select throws_ok(
  $$ select author_user_id from public.provider_neighbor_notes $$,
  '42501', null,
  'a leitura direta nao entrega o id do autor'
);
select throws_ok(
  $$ select * from public.provider_neighbor_notes $$,
  '42501', null,
  'select * tambem nao entrega o autor'
);
select throws_ok(
  $$ select created_at from public.provider_neighbor_notes $$,
  '42501', null,
  'a leitura direta nao entrega a hora exata da nota'
);
select throws_ok(
  $$ select id from public.provider_neighbor_notes order by created_at $$,
  '42501', null,
  'nem ordenar pela hora exata a leitura direta deixa'
);
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
  where is_mine
), 1, 'a RPC de leitura marca a nota propria sem revelar o autor');
select ok((
  select to_jsonb(n) ? 'author_user_id' or to_jsonb(n) ? 'author'
  from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid) n limit 1
) is not true, 'a RPC de leitura nao tem coluna de autor');

select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 1, 'a dona do negocio le as notas da vizinhanca');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
  where is_mine
), 0, 'a nota de outra pessoa nao e marcada como propria');
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, 'Elogio da propria dona.') $$,
  '42501', null,
  'a dona nao escreve nota sobre o proprio negocio'
);
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Elogio da propria dona.') $$,
  '42501', null,
  'a dona nao escreve nota sobre o proprio negocio nem pela RPC'
);

select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 1, 'outro membro da cidade le a nota');

-- Fora da cidade e anônimo: negados.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select is((
  select count(*)::integer from public.provider_neighbor_notes
), 0, 'membro de outra cidade nao le a nota');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 0, 'membro de outra cidade nao le a nota pela RPC');
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, 'De fora da cidade.') $$,
  '42501', null,
  'membro de outra cidade nao escreve nota'
);
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'De fora da cidade.') $$,
  '42501', 'business not found',
  'membro de outra cidade tambem nao escreve pela RPC (business not found)'
);
-- A visibilidade vem ANTES da contagem: quem nao ve o negocio recebe business not found mesmo
-- com 3 notas ja gravadas nele (linhas fabricadas com o gatilho desligado), nunca o limite.
reset role;
alter table public.provider_neighbor_notes disable trigger provider_neighbor_notes_before_insert;
insert into public.provider_neighbor_notes (provider_id, locality_id, author_user_id, body)
select current_setting('test.negocio')::uuid, '00000000-0000-4000-8000-000000000001',
       '10000000-0000-4000-8000-000000000003', 'Fabricada ' || g
from generate_series(1, 3) g;
alter table public.provider_neighbor_notes enable trigger provider_neighbor_notes_before_insert;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Depois do limite.') $$,
  '42501', 'business not found',
  'a visibilidade e checada antes dos limites (o limite nao vira oraculo de existencia)'
);
reset role;
delete from public.provider_neighbor_notes
where author_user_id = '10000000-0000-4000-8000-000000000003';
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000005');
select is((
  select count(*)::integer from public.provider_neighbor_notes
), 0, 'quem nao e membro de cidade nenhuma nao le a nota');
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, 'Sem cidade.') $$,
  '42501', null,
  'quem nao e membro de cidade nenhuma nao escreve nota'
);
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Sem cidade.') $$,
  '42501', 'business not found',
  'quem nao e membro de cidade nenhuma nao escreve pela RPC'
);
select pg_temp.agir_como('anon');
select throws_ok($$ select count(*) from public.provider_neighbor_notes $$, '42501', null,
  'anonimo nao le a tabela de notas');
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, 'Anonimo.') $$,
  '42501', null,
  'anonimo nao escreve nota'
);
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Anonimo.') $$,
  '42501', null,
  'anonimo nao escreve pela RPC'
);
select throws_ok(
  $$ select public.delete_my_provider_neighbor_note(
       current_setting('test.negocio')::uuid, '99999999-9999-4999-8999-999999999999') $$,
  '42501', null,
  'anonimo nao apaga pela RPC'
);
select throws_ok(
  $$ select * from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid) $$,
  '42501', null,
  'anonimo nao le as notas pela RPC'
);

-- Notas não se editam e ninguém apaga direto: a remoção do autor é a RPC (lógica).
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is(pg_temp.authz_probe_mutation($q$
  update public.provider_neighbor_notes set body = 'Editada'
$q$), -1, 'ninguem edita nota (sem grant de update)');
select is(pg_temp.authz_probe_mutation($q$
  delete from public.provider_neighbor_notes
$q$), -1, 'nem o autor apaga direto: sem grant de delete, a nota so sai pela RPC logica');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is(pg_temp.authz_probe_mutation($q$
  delete from public.provider_neighbor_notes
$q$), -1, 'a dona do negocio nao apaga a nota de outra pessoa');

-- Limite por autor: 3 por negócio.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
insert into public.provider_neighbor_notes (provider_id, body)
values (current_setting('test.negocio')::uuid, 'Segunda nota.'),
       (current_setting('test.negocio')::uuid, 'Terceira nota.');
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, 'Quarta nota.') $$,
  '54000', 'too many notes for this business',
  'a quarta nota do mesmo autor no mesmo negocio e recusada'
);
-- O veto de conta vem ANTES do limite: conta suspensa com as 3 notas recebe o veto, nao 54000.
reset role;
insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000002');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Quarta nota.') $$,
  '42501', 'account cannot write content',
  'conta suspensa no limite recebe o veto de conta, nao o limite'
);
reset role;
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000002';
insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000002', now() + interval '30 days');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Quarta nota.') $$,
  '42501', 'account cannot write content',
  'conta com exclusao pedida no limite recebe o veto de conta, nao o limite'
);
reset role;
delete from public.account_deletion_requests where user_id = '10000000-0000-4000-8000-000000000002';
-- Horas distintas e conhecidas, para provar a hora real da propria nota e o dia das alheias.
update public.provider_neighbor_notes set created_at = now() - interval '2 seconds'
where body = 'Entrega rapida no Centro.';
update public.provider_neighbor_notes set created_at = now() - interval '1 second'
where body = 'Segunda nota.';
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');

-- Leitura: a nota dos outros sai so com o DIA (meio-dia em Brasilia); a propria, com a hora real.
select is((
  select count(distinct l.created_at)::integer
  from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid) l
  where l.is_mine
), 3, 'a autora ve a hora real das proprias notas (tres horas distintas)');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select ok((
  select bool_and(
           (l.created_at at time zone 'America/Sao_Paulo')::time = time '12:00'
           and (l.created_at at time zone 'America/Sao_Paulo')::date
               = (now() at time zone 'America/Sao_Paulo')::date
         )
  from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid) l
  where not l.is_mine
), 'a nota de outra pessoa sai so com a data (meio-dia), sem a hora real');
select is((
  select count(distinct l.created_at)::integer
  from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid) l
), 1, 'tres notas de horas diferentes saem com o mesmo valor: a hora nao vaza');
-- Paginacao por cursor opaco: o id da ultima nota entregue (ordem: Terceira, Segunda, Primeira).
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid, 2)
), 2, 'a primeira pagina respeita o limite');
select set_config('test.cursor', (
  select t.id::text
  from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid, 2)
       with ordinality as t(id, body, created_at, is_mine, ord)
  order by t.ord desc limit 1
), true);
select is((
  select count(*)::integer
  from public.list_provider_neighbor_notes(
    current_setting('test.negocio')::uuid, 2, current_setting('test.cursor')::uuid
  )
), 1, 'o cursor devolve o resto, depois da ultima nota da pagina');
select is((
  select count(*)::integer
  from public.list_provider_neighbor_notes(
    current_setting('test.negocio')::uuid, 50, current_setting('test.cursor')::uuid
  ) l
  where l.id = current_setting('test.cursor')::uuid
), 0, 'a pagina seguinte nao repete a nota do cursor');
select is((
  select count(*)::integer
  from public.list_provider_neighbor_notes(
    current_setting('test.negocio')::uuid, 20, '99999999-9999-4999-8999-999999999999'
  )
), 0, 'cursor desconhecido devolve pagina vazia, sem erro que diferencie');

-- Remocao pela RPC (logica): so a propria, so no negocio certo.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select is(
  public.delete_my_provider_neighbor_note(current_setting('test.negocio')::uuid, (
    select id from public.provider_neighbor_notes where body = 'Terceira nota.'
  )),
  false,
  'outro membro nao remove a nota alheia pela RPC (devolve false)'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is(
  public.delete_my_provider_neighbor_note('99999999-9999-4999-8999-999999999999', (
    select id from public.provider_neighbor_notes where body = 'Terceira nota.'
  )),
  false,
  'negocio errado: a RPC nao remove a nota de outro negocio (false)'
);
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where body = 'Terceira nota.'
), 1, 'a nota continua visivel depois da tentativa com o negocio errado');
-- A ancora do cursor removida continua valendo: a proxima pagina vem do mesmo ponto.
select is(
  public.delete_my_provider_neighbor_note(
    current_setting('test.negocio')::uuid, current_setting('test.cursor')::uuid
  ),
  true,
  'a autora remove a nota que serviu de cursor'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer
  from public.list_provider_neighbor_notes(
    current_setting('test.negocio')::uuid, 50, current_setting('test.cursor')::uuid
  )
), 1, 'com a nota do cursor removida, a proxima pagina ainda vem (a ancora vale)');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'a nota removida pelo autor some da leitura dos outros');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'e some tambem da lista do proprio autor');
select is(
  public.delete_my_provider_neighbor_note(
    current_setting('test.negocio')::uuid, current_setting('test.cursor')::uuid
  ),
  false,
  'remover de novo a mesma nota devolve false'
);
select is(
  public.delete_my_provider_neighbor_note(
    current_setting('test.negocio')::uuid, '99999999-9999-4999-8999-999999999999'
  ),
  false,
  'nota inexistente devolve false'
);
-- Apagar e republicar nao libera vaga: a nota removida continua contando (3 por negocio).
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Quarta, depois de remover.') $$,
  '54000', 'too many notes for this business',
  'apagar e republicar nao libera vaga: a nota removida continua contando no limite do negocio'
);
reset role;
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
    and author_user_id = '10000000-0000-4000-8000-000000000002'
), 3, 'a linha da nota removida continua na tabela (remocao logica)');
select ok((
  select author_deleted_at is not null from public.provider_neighbor_notes
  where id = current_setting('test.cursor')::uuid
), 'e marcada como removida pelo autor');
-- Limpeza do cenario (como dono do banco): volta a so uma nota da autora neste negocio.
delete from public.provider_neighbor_notes
where provider_id = current_setting('test.negocio')::uuid
  and body in ('Segunda nota.', 'Terceira nota.');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 1, 'depois da limpeza, sobra so a primeira nota da autora');

-- Limite diario: 10 por dia no total. As notas de outros negocios sao fabricadas com o gatilho
-- desligado (a ficha da casa so aceita 3 por negocio); o gatilho volta antes de qualquer teste.
reset role;
select set_config('request.jwt.claim.sub', '', true);
insert into auth.users (id, email)
select ('10000000-0000-4000-8000-0000000000e' || g)::uuid, 'dummy' || g || '@example.invalid'
from generate_series(1, 3) g;
insert into public.provider_profiles (id, owner_user_id, display_name, category)
select ('80000000-0000-4000-8000-0000000000e' || g)::uuid,
       ('10000000-0000-4000-8000-0000000000e' || g)::uuid, 'Negocio ' || g, 'alimentacao'
from generate_series(1, 3) g;
alter table public.provider_neighbor_notes disable trigger provider_neighbor_notes_before_insert;
insert into public.provider_neighbor_notes (provider_id, locality_id, author_user_id, body)
select ('80000000-0000-4000-8000-0000000000e' || ((g - 1) / 3 + 1))::uuid,
       '00000000-0000-4000-8000-000000000001',
       '10000000-0000-4000-8000-000000000002', 'Fabricada ' || g
from generate_series(1, 8) g;
alter table public.provider_neighbor_notes enable trigger provider_neighbor_notes_before_insert;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select lives_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Decima nota.') $$,
  'a decima nota do dia ainda passa (9 + 1)'
);
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Decima primeira.') $$,
  '54000', 'too many notes today',
  'a decima primeira nota do dia e recusada'
);
reset role;
delete from public.provider_neighbor_notes
where body = 'Decima nota.' or body like 'Fabricada %';
delete from public.provider_profiles where id::text like '80000000-0000-4000-8000-0000000000e%';
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');

-- ── Conta suspensa: lê, mas não escreve nem apaga.
reset role;
insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000002');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 1, 'conta suspensa continua lendo as notas');
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, 'Nota de suspenso.') $$,
  '42501', null,
  'conta suspensa nao escreve nota'
);
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Nota de suspenso.') $$,
  '42501', null,
  'conta suspensa nao escreve nota pela RPC'
);
select throws_ok(
  $$ select public.delete_my_provider_neighbor_note(
       current_setting('test.negocio')::uuid, (select id from public.provider_neighbor_notes limit 1)) $$,
  '42501', 'account cannot write content',
  'conta suspensa nao apaga pela RPC (veto, distinto de nao e sua)'
);
select is(pg_temp.authz_probe_mutation($q$
  delete from public.provider_neighbor_notes
$q$), -1, 'conta suspensa nao apaga direto (nem ninguem: sem grant de delete)');
-- Suspensão vencida devolve a escrita.
reset role;
update public.profile_suspensions
set expires_at = now() - interval '1 minute'
where user_id = '10000000-0000-4000-8000-000000000002';
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is(pg_temp.authz_probe_mutation($q$
  insert into public.provider_neighbor_notes (provider_id, body)
  values (current_setting('test.negocio')::uuid, 'Depois da suspensao.')
$q$), 1, 'suspensao vencida devolve a escrita de nota');
reset role;
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000002';

-- ── Exclusão de conta pedida: congela a escrita e some da leitura dos outros.
insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000002', now() + interval '30 days');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, 'Com exclusao pedida.') $$,
  '42501', null,
  'exclusao pedida impede escrever nota'
);
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Com exclusao pedida.') $$,
  '42501', null,
  'exclusao pedida impede escrever nota pela RPC'
);
select throws_ok(
  $$ select public.delete_my_provider_neighbor_note(
       current_setting('test.negocio')::uuid, '99999999-9999-4999-8999-999999999999') $$,
  '42501', 'account cannot write content',
  'exclusao pedida impede apagar pela RPC'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 0, 'nota de conta com exclusao pedida some para os outros');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 0, 'nota de conta com exclusao pedida some tambem da leitura direta');
reset role;
delete from public.account_deletion_requests where user_id = '10000000-0000-4000-8000-000000000002';

-- ── Bloqueio NAO filtra a nota (anti-oraculo de autoria) ───────────────────────
-- Se bloquear alguem fizesse a nota dele sumir, bloquear X e reler a ficha diria se X a escreveu.
-- Por isso a contagem de quem le nao muda com nenhum bloqueio, em nenhum sentido.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
insert into public.provider_neighbor_notes (provider_id, body)
values (current_setting('test.negocio')::uuid, 'Nota de quem sera bloqueado.');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'sem bloqueio a dona ve as duas notas (uma de u2 e uma de u4)');
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'anti-oraculo: a leitora bloqueia o autor e a contagem da RPC nao muda');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 2, 'anti-oraculo: a leitura direta tambem nao muda quando a leitora bloqueia o autor');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'anti-oraculo: o autor bloqueia a leitora e a contagem dela nao muda');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'anti-oraculo: bloqueada pelo autor, a leitora continua vendo as duas notas');
reset role;
delete from public.dm_blocks;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'desbloquear tambem nao muda nada');

-- ── Denuncia da nota: a defesa no lugar do filtro de bloqueio ──────────────────
reset role;
insert into auth.users (id, email)
values ('10000000-0000-4000-8000-0000000000d1', 'operator@example.invalid');
insert into public.operators (auth_user_id) values ('10000000-0000-4000-8000-0000000000d1');
select set_config('test.nota_u4', (
  select id::text from public.provider_neighbor_notes
  where author_user_id = '10000000-0000-4000-8000-000000000004'
), true);
select set_config('test.nota_u2', (
  select id::text from public.provider_neighbor_notes
  where author_user_id = '10000000-0000-4000-8000-000000000002'
), true);

select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select throws_ok(
  $$ insert into public.reports (reporter_user_id, target_type, target_id, reason)
     values ('10000000-0000-4000-8000-000000000004', 'provider_neighbor_note',
             current_setting('test.nota_u4')::uuid, 'denuncia da propria nota') $$,
  'P0001', 'cannot report your own content',
  'a autora nao denuncia a propria nota'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select lives_ok(
  $$ insert into public.reports (reporter_user_id, target_type, target_id, reason)
     values ('10000000-0000-4000-8000-000000000001', 'provider_neighbor_note',
             current_setting('test.nota_u4')::uuid, 'ofensa na nota') $$,
  'a dona denuncia a nota de outra pessoa'
);
select throws_ok(
  $$ insert into public.reports (reporter_user_id, target_type, target_id, reason)
     values ('10000000-0000-4000-8000-000000000001', 'provider_neighbor_note',
             current_setting('test.nota_u4')::uuid, 'de novo') $$,
  '23505', null,
  'a mesma pessoa nao tem duas denuncias abertas na mesma nota'
);
select lives_ok(
  $$ insert into public.reports (reporter_user_id, target_type, target_id, reason)
     values ('10000000-0000-4000-8000-000000000001', 'provider_neighbor_note',
             current_setting('test.nota_u2')::uuid, 'nota que nao viola nada') $$,
  'a dona denuncia outra nota'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select throws_ok(
  $$ select * from public.list_open_reports() $$,
  '42501', null,
  'membro nao le a fila do operador'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok(
  $$ select public.resolve_report(r.id, '10000000-0000-4000-8000-000000000002', 'hide', null)
       from public.reports r limit 1 $$,
  '42501', null,
  'membro nao resolve denuncia'
);
-- O autor remove a propria nota com a denuncia aberta: a denuncia sobrevive, com texto e autora.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select is(
  public.delete_my_provider_neighbor_note(
    current_setting('test.negocio')::uuid, current_setting('test.nota_u4')::uuid),
  true,
  'o autor remove a nota denunciada antes da decisao do operador'
);
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where id = current_setting('test.nota_u4')::uuid
), 0, 'a nota removida pelo autor some para ele (leitura direta)');
reset role;
select is((
  select target_excerpt from public.list_open_reports()
  where target_id = current_setting('test.nota_u4')::uuid
), 'Nota de quem sera bloqueado.', 'a fila do operador continua mostrando o texto da nota removida pelo autor');
select ok((
  select target_author_name is not null from public.list_open_reports()
  where target_id = current_setting('test.nota_u4')::uuid
), 'e a autora da nota removida pelo autor');
select is((
  select status::text from public.reports where target_id = current_setting('test.nota_u4')::uuid
), 'open', 'a denuncia aberta sobrevive a remocao pelo autor');
select lives_ok(
  $$ select public.resolve_report(
       (select id from public.reports where target_id = current_setting('test.nota_u4')::uuid),
       '10000000-0000-4000-8000-0000000000d1', 'hide', 'ofensiva') $$,
  'o operador oculta a nota denunciada, ja removida pelo autor (sem target missing)'
);
select lives_ok(
  $$ select public.resolve_report(
       (select id from public.reports where target_id = current_setting('test.nota_u2')::uuid),
       '10000000-0000-4000-8000-0000000000d1', 'dismiss', 'sem violacao') $$,
  'o operador mantem a nota que nao viola'
);
select is((
  select is_deleted from public.provider_neighbor_notes where id = current_setting('test.nota_u4')::uuid
), true, 'ocultar marca a nota (a linha fica como evidencia)');
select is((
  select is_deleted from public.provider_neighbor_notes where id = current_setting('test.nota_u2')::uuid
), false, 'manter nao oculta a nota');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 1, 'a nota ocultada some da leitura (RPC) para todos');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 1, 'a nota ocultada some da leitura direta');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 1, 'a nota ocultada some tambem para a autora (so resta a de u2)');
select is(
  public.delete_my_provider_neighbor_note(
    current_setting('test.negocio')::uuid, current_setting('test.nota_u4')::uuid),
  false,
  'a autora nao remove a nota ja ocultada (a evidencia fica)'
);
reset role;
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where id = current_setting('test.nota_u4')::uuid
), 1, 'a nota ocultada continua na tabela depois da tentativa de apagar');

-- ── Escrita so de membro ATIVO: read_only le a ficha do prestador civil, mas nao escreve ───────
-- O prestador civil com alcance de cidade e visivel a qualquer membro (can_see_provider nao
-- exige acesso ativo ali), entao e o caso em que so o predicado de escrita separa ler de escrever.
reset role;
insert into public.provider_reach (provider_id, scope_type, scope_id, source)
select p.id, 'locality', '00000000-0000-4000-8000-000000000001', 'free'
from public.provider_profiles p where p.owner_user_id = '10000000-0000-4000-8000-000000000006';
select set_config('test.civil', (
  select id::text from public.provider_profiles
  where owner_user_id = '10000000-0000-4000-8000-000000000006'
), true);
insert into public.locality_memberships (user_id, locality_id, access)
values ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001', 'read_only');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select lives_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.civil')::uuid, 'Atendeu bem em casa.') $$,
  'membro ativo escreve nota na ficha do prestador civil'
);
select is((
  select locality_id from public.provider_neighbor_notes
  where provider_id = current_setting('test.civil')::uuid
), '00000000-0000-4000-8000-000000000001'::uuid,
  'a cidade da nota do prestador civil e a do alcance');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000005');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.civil')::uuid)
), 1, 'membro read_only LE as notas da ficha do prestador civil');
select throws_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.civil')::uuid, 'Nota de quem so le.') $$,
  '42501', null,
  'membro read_only NAO escreve nota na ficha do prestador civil (predicado ativo)'
);
select throws_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.civil')::uuid, 'Direto, so le.') $$,
  '42501', null,
  'membro read_only tambem nao escreve por insert direto'
);
reset role;
delete from public.locality_memberships
where user_id = '10000000-0000-4000-8000-000000000005';
delete from public.provider_neighbor_notes where provider_id = current_setting('test.civil')::uuid;

-- ── Autor apagado: a nota cai junto com a conta.
reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '', true);
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where author_user_id = '10000000-0000-4000-8000-000000000004'
), 1, 'antes de apagar a conta do autor a nota existe');
delete from public.locality_memberships where user_id = '10000000-0000-4000-8000-000000000004';
delete from public.profiles where user_id = '10000000-0000-4000-8000-000000000004';
delete from auth.users where id = '10000000-0000-4000-8000-000000000004';
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where author_user_id = '10000000-0000-4000-8000-000000000004'
), 0, 'a nota do autor apagado sai com a conta');

-- ── Negócio ocultado ou apagado: as notas somem com ele.
update public.provider_profiles set is_deleted = true
where id = current_setting('test.negocio')::uuid;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 0, 'negocio ocultado leva as notas junto na leitura');
reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '', true);
update public.provider_profiles set is_deleted = false
where id = current_setting('test.negocio')::uuid;

-- ── A cidade da nota segue a do negócio: se o negócio muda de cidade, a nota não vaza.
-- A dona se muda junto para a cidade nova, para o negocio continuar VISIVEL a quem e de la
-- (sem isso o zero abaixo seria so "nao ve o negocio", e o teste nao provaria a nota).
update public.locality_memberships
set locality_id = '00000000-0000-4000-8000-000000000002'
where user_id = '10000000-0000-4000-8000-000000000001';
update public.provider_reach set active = false
where provider_id = current_setting('test.negocio')::uuid;
insert into public.provider_reach (provider_id, scope_type, scope_id, source, active)
values (current_setting('test.negocio')::uuid, 'locality',
        '00000000-0000-4000-8000-000000000002', 'free', true)
on conflict (provider_id, scope_type, scope_id) do update set active = true;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select is((
  select count(*)::integer from public.provider_profiles
  where id = current_setting('test.negocio')::uuid
), 1, 'a cidade nova ve o negocio depois da mudanca');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 0, 'e mesmo vendo o negocio nao le a nota da cidade antiga (a nota nao migra)');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 0, 'nem pela leitura direta');
select lives_ok(
  $$ select * from public.add_provider_neighbor_note(current_setting('test.negocio')::uuid, 'Ja moro na cidade nova.') $$,
  'a cidade nova escreve nota no negocio que mudou para la'
);
reset role;
select is((
  select locality_id from public.provider_neighbor_notes where body = 'Ja moro na cidade nova.'
), '00000000-0000-4000-8000-000000000002'::uuid, 'a nota nova segue a cidade atual do negocio');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 1, 'a dona, ja na cidade nova, ve so a nota da cidade atual do negocio');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 0, 'quem ficou na cidade antiga nao le nota nenhuma do negocio que saiu de la');

select * from finish();
rollback;
