-- V1-003 (R3): ficha de negócio rica. Horário e bairros atendidos só o dono muda, com o
-- veto de conta suspensa; as notas datadas da vizinhança ficam presas à cidade DO NEGÓCIO
-- (derivada no banco, nunca enviada pelo cliente), só membros dessa cidade leem e escrevem,
-- a leitura nunca devolve o autor, e nota de autor bloqueado, apagado ou de conta com exclusão
-- pedida some.
-- Correção: 20261130192135_v1_003_ficha_rica.sql.
-- Execução somente em Supabase LOCAL: fixtures de exemplo e rollback.
begin;
create extension if not exists pgtap with schema extensions;
select plan(78);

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
  and has_table_privilege('authenticated', 'public.provider_neighbor_notes', 'delete'),
  'authenticated so tem os comandos usados (select de colunas, insert, delete); anon nada'
);
select ok(
  not has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'author_user_id', 'select')
  and not has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'author_user_id', 'insert')
  and not has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'locality_id', 'insert')
  and has_column_privilege('authenticated', 'public.provider_neighbor_notes', 'body', 'insert'),
  'autor e cidade da nota nao sao lidos nem enviados pelo cliente'
);
select is((
  select count(*)::integer
  from pg_policies
  where schemaname = 'public'
    and tablename = 'provider_neighbor_notes'
    and permissive = 'RESTRICTIVE'
    and policyname like '%\_veto\_conta\_%'
), 2, 'notas com veto restritivo de conta em insert e delete');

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
select lives_ok(
  $$ insert into public.provider_neighbor_notes (provider_id, body)
     values (current_setting('test.negocio')::uuid, 'Entrega rapida no Centro.') $$,
  'membro da cidade escreve nota'
);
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
  $$ select * from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid) $$,
  '42501', null,
  'anonimo nao le as notas pela RPC'
);

-- Notas não se editam; só o autor apaga.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is(pg_temp.authz_probe_mutation($q$
  update public.provider_neighbor_notes set body = 'Editada'
$q$), -1, 'ninguem edita nota (sem grant de update)');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is(pg_temp.authz_probe_mutation($q$
  delete from public.provider_neighbor_notes
$q$), 0, 'a dona do negocio nao apaga a nota de outra pessoa');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select is(pg_temp.authz_probe_mutation($q$
  delete from public.provider_neighbor_notes
$q$), 0, 'outro membro da cidade nao apaga a nota alheia');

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
select is(pg_temp.authz_probe_mutation($q$
  delete from public.provider_neighbor_notes
  where body in ('Segunda nota.', 'Terceira nota.')
$q$), 2, 'o autor apaga as proprias notas');
delete from public.provider_neighbor_notes where body in ('Segunda nota.', 'Terceira nota.');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 1, 'depois de apagar, sobra so a primeira nota do autor');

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
select ok(pg_temp.authz_probe_mutation($q$
  delete from public.provider_neighbor_notes
$q$) <= 0, 'conta suspensa nao apaga a propria nota');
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

-- ── Bloqueio: some para quem bloqueou e para quem foi bloqueado.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
insert into public.provider_neighbor_notes (provider_id, body)
values (current_setting('test.negocio')::uuid, 'Nota de quem sera bloqueado.');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'sem bloqueio a dona ve as duas notas (uma de u2 e uma de u4)');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 1, 'a nota de autor bloqueado pelo leitor some da RPC');
select is((
  select count(*)::integer from public.provider_neighbor_notes
  where provider_id = current_setting('test.negocio')::uuid
), 1, 'a nota de autor bloqueado pelo leitor some da leitura direta');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'quem nao tem bloqueio nenhum continua vendo todas');
-- Sentido contrario: a autora (u2) bloqueia o leitor (u4); u4 deixa de ver a nota dela.
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
  where not is_mine
), 0, 'o leitor bloqueado pela autora nao ve a nota dela');
reset role;
delete from public.dm_blocks;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 2, 'desbloquear devolve a nota');

-- ── Autor apagado: a nota cai junto com a conta.
reset role;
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
update public.provider_profiles set is_deleted = false
where id = current_setting('test.negocio')::uuid;

-- ── A cidade da nota segue a do negócio: se o negócio muda de cidade, a nota não vaza.
insert into public.locality_memberships (user_id, locality_id)
values ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002')
on conflict do nothing;
update public.provider_reach set active = false
where provider_id = current_setting('test.negocio')::uuid;
insert into public.provider_reach (provider_id, scope_type, scope_id, source, active)
values (current_setting('test.negocio')::uuid, 'locality',
        '00000000-0000-4000-8000-000000000002', 'free', true)
on conflict (provider_id, scope_type, scope_id) do update set active = true;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 0, 'depois que o negocio muda de cidade a nota da cidade antiga some para a antiga');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select is((
  select count(*)::integer from public.list_provider_neighbor_notes(current_setting('test.negocio')::uuid)
), 0, 'e nao aparece para a cidade nova (a nota nao migra)');

select * from finish();
rollback;
