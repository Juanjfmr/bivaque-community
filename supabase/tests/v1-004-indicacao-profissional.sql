-- V1-004 (R3): indicar profissional com consentimento. O pendente (nome e telefone de terceiro) fica
-- em private.professional_indications, sem grant para ninguém do cliente (nem para quem indicou); o
-- token tem 32 bytes e só o digest bytea é gravado; o GET do link (read_professional_indication,
-- STABLE) não muda a linha; só o POST decide (aceitar cria ou liga a ficha da cidade, recusar apaga);
-- token expirado, usado ou desconhecido respondem igual; pendência de 14 dias é purgada; conta
-- suspensa não indica e o link dela morre; o pedido "Assumir ou remover" responde igual com ou sem dono.
-- Correção: 20261203182328_v1_004_indicacao_profissional.sql.
-- Execução somente em Supabase LOCAL: fixtures de exemplo (example.invalid, telefones fictícios) e rollback.
begin;
create extension if not exists pgtap with schema extensions;
select plan(161);

\ir fixtures/foundation.inc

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

-- Cria uma indicação como a pessoa pedida e guarda id e token em test.<chave>_id e test.<chave>_tok.
-- Volta ao papel de dono do banco depois (as asserções de catálogo e de linha são feitas como ele).
create function pg_temp.indicar(p_uid text, p_chave text, p_nome text, p_telefone text)
returns void language plpgsql
as $ind$
declare v record;
begin
  perform pg_temp.agir_como(p_uid);
  select * into v from public.create_professional_indication(p_nome, p_telefone, 'casa_e_reformas');
  perform set_config('test.' || p_chave || '_id', v.id::text, true);
  perform set_config('test.' || p_chave || '_tok', v.token, true);
  reset role;
end;
$ind$;

-- u1..u4 (cidade 1: u1, u2, u4; cidade 2: u3), u5 sem vínculo. u6 é a quinta pessoa da cidade 1
-- (o teto de pedidos de assumir e o veto de exclusão pedida usam contas à parte).
insert into auth.users (id, email)
values ('10000000-0000-4000-8000-000000000006', 'seventh-member@example.invalid');
insert into public.locality_memberships (user_id, locality_id)
values ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001');
insert into public.profiles (user_id, display_name, visibility)
values ('10000000-0000-4000-8000-000000000006', 'Member Six', 'locality_members');

-- ── Catálogo: RLS forçada, grants mínimos, token bytea, funções definer com search_path vazio.
select ok((
  select bool_and(c.relrowsecurity and c.relforcerowsecurity)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where (n.nspname, c.relname) in (
    ('private', 'professional_indications'), ('public', 'indicated_businesses'),
    ('private', 'business_claim_requests'), ('private', 'indicacao_limits')
  )
), 'as quatro tabelas novas tem RLS habilitada e forcada');
select is((
  select count(*)::integer from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where (n.nspname, c.relname) in (
    ('private', 'professional_indications'), ('public', 'indicated_businesses'),
    ('private', 'business_claim_requests'), ('private', 'indicacao_limits')
  )
), 4, 'as quatro tabelas existem');
select is((
  select count(*)::integer from pg_policies
  where schemaname = 'private'
    and tablename in ('professional_indications', 'business_claim_requests', 'indicacao_limits')
), 0, 'as tabelas privadas nao tem policy: sem grant e sem policy, so as funcoes definer chegam nelas');
select ok(
  not has_table_privilege('authenticated', 'private.professional_indications', 'select')
  and not has_table_privilege('authenticated', 'private.professional_indications', 'insert')
  and not has_table_privilege('authenticated', 'private.professional_indications', 'update')
  and not has_table_privilege('authenticated', 'private.professional_indications', 'delete')
  and not has_table_privilege('anon', 'private.professional_indications', 'select')
  and not has_table_privilege('service_role', 'private.professional_indications', 'select')
  and not has_table_privilege('service_role', 'private.professional_indications', 'update'),
  'ninguem do cliente (nem authenticated, anon ou service_role) tem privilegio de tabela no pendente'
);
select ok(
  not has_column_privilege('authenticated', 'private.professional_indications', 'display_name', 'select')
  and not has_column_privilege('authenticated', 'private.professional_indications', 'contact_phone', 'select')
  and not has_column_privilege('authenticated', 'private.professional_indications', 'created_at', 'select')
  and not has_column_privilege('authenticated', 'private.professional_indications', 'token_digest', 'select')
  and not has_column_privilege('authenticated', 'private.professional_indications', 'indicated_by_user_id', 'select'),
  'nenhuma coluna do pendente e legivel pelo cliente: nome, telefone, data, digest e quem indicou'
);
select ok(
  not has_table_privilege('authenticated', 'private.business_claim_requests', 'select')
  and not has_table_privilege('authenticated', 'private.business_claim_requests', 'insert')
  and not has_table_privilege('service_role', 'private.business_claim_requests', 'select')
  and not has_table_privilege('authenticated', 'private.indicacao_limits', 'select')
  and not has_table_privilege('service_role', 'private.indicacao_limits', 'select'),
  'pedidos de assumir e limites: sem privilegio de tabela para o cliente e para service_role'
);
select ok(
  has_column_privilege('authenticated', 'public.indicated_businesses', 'id', 'select')
  and has_column_privilege('authenticated', 'public.indicated_businesses', 'locality_id', 'select')
  and has_column_privilege('authenticated', 'public.indicated_businesses', 'display_name', 'select')
  and has_column_privilege('authenticated', 'public.indicated_businesses', 'category', 'select')
  and not has_column_privilege('authenticated', 'public.indicated_businesses', 'contact_phone', 'select')
  and not has_column_privilege('authenticated', 'public.indicated_businesses', 'created_at', 'select')
  and not has_column_privilege('authenticated', 'public.indicated_businesses', 'consented_at', 'select')
  and not has_column_privilege('authenticated', 'public.indicated_businesses', 'is_deleted', 'select'),
  'a ficha indicada entrega so id, cidade, nome e categoria: telefone, datas e moderacao ficam fora'
);
select ok(
  not has_table_privilege('authenticated', 'public.indicated_businesses', 'insert')
  and not has_table_privilege('authenticated', 'public.indicated_businesses', 'update')
  and not has_table_privilege('authenticated', 'public.indicated_businesses', 'delete')
  and not has_table_privilege('anon', 'public.indicated_businesses', 'select')
  and has_column_privilege('service_role', 'public.indicated_businesses', 'is_deleted', 'update')
  and not has_column_privilege('service_role', 'public.indicated_businesses', 'contact_phone', 'update'),
  'ninguem escreve a ficha indicada pelo cliente; anon nada; service_role so oculta'
);
select is((
  select data_type from information_schema.columns
  where table_schema = 'private' and table_name = 'professional_indications' and column_name = 'token_digest'
), 'bytea', 'o token e guardado como digest bytea');
select is((
  select count(*)::integer from information_schema.columns
  where table_schema = 'private' and table_name = 'professional_indications'
    and column_name in ('token', 'token_hash', 'token_text')
), 0, 'nao ha coluna de token em claro nem em text');
select ok(
  has_function_privilege('anon', 'public.read_professional_indication(text)', 'execute')
  and has_function_privilege('anon', 'public.decide_professional_indication(text,boolean)', 'execute')
  and not has_function_privilege('anon', 'public.create_professional_indication(text,text,public.provider_category)', 'execute')
  and not has_function_privilege('anon', 'public.list_my_professional_indications()', 'execute')
  and not has_function_privilege('anon', 'public.withdraw_professional_indication(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.request_business_claim(uuid,text,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.get_indicated_business_phone(uuid)', 'execute'),
  'anon executa so a leitura e a decisao do link; o resto exige sessao'
);
select ok(
  has_function_privilege('authenticated', 'public.create_professional_indication(text,text,public.provider_category)', 'execute')
  and has_function_privilege('authenticated', 'public.request_business_claim(uuid,text,text,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.indicacao_limite_ip(text,text,integer,integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.list_business_claim_requests()', 'execute')
  and not has_function_privilege('authenticated', 'private.purge_stale_professional_indications()', 'execute')
  and not has_function_privilege('authenticated', 'private.professional_indication_is_live(text,timestamptz,uuid)', 'execute')
  and has_function_privilege('service_role', 'public.indicacao_limite_ip(text,text,integer,integer)', 'execute')
  and has_function_privilege('service_role', 'public.list_business_claim_requests()', 'execute')
  and has_function_privilege('service_role', 'private.purge_stale_professional_indications()', 'execute'),
  'limite por IP, fila do operador e purga so para service_role; o predicado de validade para ninguem'
);
select ok((
  select bool_and(p.prosecdef and p.proconfig = array['search_path=""'])
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname, p.proname) in (
    ('public', 'create_professional_indication'), ('public', 'list_my_professional_indications'),
    ('public', 'withdraw_professional_indication'), ('public', 'read_professional_indication'),
    ('public', 'decide_professional_indication'), ('public', 'get_indicated_business_phone'),
    ('public', 'request_business_claim'), ('public', 'list_business_claim_requests'),
    ('public', 'indicacao_limite_ip'), ('private', 'purge_stale_professional_indications'),
    ('private', 'professional_indication_is_live')
  )
), 'todas as funcoes novas sao definer com search_path vazio');
select ok(
  (select p.provolatile = 's' from pg_proc p where p.oid = 'public.read_professional_indication(text)'::regprocedure)
  and (select p.provolatile = 'v' from pg_proc p where p.oid = 'public.decide_professional_indication(text,boolean)'::regprocedure),
  'a leitura do link e STABLE (nao escreve); so a decisao e volatil'
);
select is((
  select count(*)::integer from cron.job
  where jobname = 'bivaque-professional-indications-purge'
    and schedule = '23 4 * * *'
    and command = 'select private.purge_stale_professional_indications()'
), 1, 'o job diario de purga esta agendado no pg_cron');
select is((
  select array_agg(a order by a) from (
    select unnest(proargnames[1:array_length(proargnames, 1)]) a
    from pg_proc where oid = 'public.list_my_professional_indications()'::regprocedure
  ) s
), array['category', 'id', 'status'], 'a lista de quem indicou so devolve id, categoria e estado: sem nome, telefone ou data');
select is((
  select array_agg(a order by a) from (
    select unnest(proargnames[1:array_length(proargnames, 1)]) a
    from pg_proc where oid = 'public.read_professional_indication(text)'::regprocedure
  ) s
), array['category', 'city_name', 'display_name', 'p_token'], 'a previa do link nao devolve telefone nem quem indicou');

-- ── Criar a indicação.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.create_professional_indication(
    E'  Joao   Eletricista ', '(92) 99999-0001', 'casa_e_reformas')
), 1, 'membro ativo cria a indicacao');
reset role;
select is((
  select count(*)::integer from private.professional_indications
  where status = 'pending_consent'
), 1, 'a indicacao nasce pending_consent');
select is((
  select display_name || '|' || contact_phone || '|' || locality_id::text
  from private.professional_indications
), 'Joao Eletricista|92999990001|00000000-0000-4000-8000-000000000001',
  'nome e telefone normalizados; a cidade e a do membro que indica, nunca enviada');
select ok((
  select octet_length(token_digest) = 32 from private.professional_indications
), 'o digest guardado tem 32 bytes');
-- O token em claro nunca esta na linha: refaz uma criacao e confere o digest contra o token devolvido.
select pg_temp.indicar('10000000-0000-4000-8000-000000000001', 'a', 'Maria Encanadora', '+55 92 98888-0002');
select ok(
  length(current_setting('test.a_tok')) = 64 and current_setting('test.a_tok') ~ '^[0-9a-f]{64}$',
  'o token devolvido tem 32 bytes aleatorios em hexadecimal'
);
select ok((
  select token_digest = extensions.digest(decode(current_setting('test.a_tok'), 'hex'), 'sha256')
  from private.professional_indications where id = current_setting('test.a_id')::uuid
), 'so o digest sha256 do token e gravado');
select ok(not exists (
  select 1 from private.professional_indications i
  where i::text like '%' || current_setting('test.a_tok') || '%'
), 'o token em claro nao aparece em nenhuma coluna da linha');
select ok((
  select contact_phone = '+5592988880002' from private.professional_indications
  where id = current_setting('test.a_id')::uuid
), 'telefone com + e codigo do pais e guardado normalizado');

-- Validação de entrada.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select * from public.create_professional_indication('Joao', '123', 'pets') $$,
  '22023', 'invalid professional indication', 'telefone curto e recusado');
select throws_ok(
  $$ select * from public.create_professional_indication('J', '92999990003', 'pets') $$,
  '22023', 'invalid professional indication', 'nome de um caractere e recusado');
select throws_ok(
  $$ select * from public.create_professional_indication('Joao', '92999990003', null) $$,
  '22023', 'invalid professional indication', 'categoria ausente e recusada');
select throws_ok(
  $$ select * from public.create_professional_indication(E'Jo\u0007ao', '92999990003', 'pets') $$,
  '22023', 'invalid professional indication', 'nome com caractere de controle e recusado');
select pg_temp.agir_como('anon');
select throws_ok(
  $$ select * from public.create_professional_indication('Joao', '92999990003', 'pets') $$,
  '42501', null, 'anonimo nao cria indicacao');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000005');
select throws_ok(
  $$ select * from public.create_professional_indication('Joao', '92999990003', 'pets') $$,
  '42501', 'an active current locality membership is required', 'quem nao e membro de cidade nao indica');

-- ── Leitura do pendente: membro, quem indicou, outra cidade e anônimo NÃO leem nome nem telefone.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok($$ select display_name from private.professional_indications $$, '42501', null,
  'membro da cidade nao le o nome pendente');
select throws_ok($$ select contact_phone from private.professional_indications $$, '42501', null,
  'membro da cidade nao le o telefone pendente');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select throws_ok($$ select display_name from private.professional_indications $$, '42501', null,
  'quem indicou nao le o nome pendente');
select throws_ok($$ select contact_phone from private.professional_indications $$, '42501', null,
  'quem indicou nao le o telefone pendente');
select throws_ok($$ select created_at from private.professional_indications $$, '42501', null,
  'quem indicou nao le a data da indicacao');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select throws_ok($$ select display_name from private.professional_indications $$, '42501', null,
  'membro de outra cidade nao le o nome pendente');
select throws_ok($$ select contact_phone from private.professional_indications $$, '42501', null,
  'membro de outra cidade nao le o telefone pendente');
select pg_temp.agir_como('anon');
select throws_ok($$ select display_name from private.professional_indications $$, '42501', null,
  'anonimo nao le o nome pendente');
select throws_ok($$ select contact_phone from private.professional_indications $$, '42501', null,
  'anonimo nao le o telefone pendente');
select throws_ok($$ select * from private.professional_indications $$, '42501', null,
  'anonimo nao le a linha inteira do pendente');

-- O pendente tambem nao vaza pela ficha publica nem pelo telefone da ficha.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((select count(*)::integer from public.indicated_businesses), 0,
  'o pendente nao aparece como ficha para o membro');
select is(public.get_indicated_business_phone(gen_random_uuid()), null,
  'telefone de ficha que nao existe devolve nulo');
select is((select count(*)::integer from public.list_my_professional_indications()), 0,
  'quem nao indicou nao ve indicacao alguma');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.list_my_professional_indications()), 2,
  'quem indicou ve as duas pendencias, como aguardando confirmacao');
select is((select string_agg(distinct status, ',') from public.list_my_professional_indications()),
  'pending_consent', 'a unica informacao de estado e aguardando confirmacao');
select pg_temp.agir_como('anon');
select throws_ok($$ select * from public.list_my_professional_indications() $$, '42501', null,
  'anonimo nao lista indicacoes');

-- ── GET do link: previa sem consumir; repetido 3 vezes nao altera a linha.
reset role;
select set_config('test.cidade1',
  (select city_name from public.localities where id = '00000000-0000-4000-8000-000000000001'), true);
select set_config('test.antes', (
  select i.ctid::text || '|' || md5(i::text) from private.professional_indications i
  where id = current_setting('test.a_id')::uuid
), true);
select pg_temp.agir_como('anon');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.a_tok'))), 1,
  'GET 1: o link mostra a previa');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.a_tok'))), 1,
  'GET 2: a previa continua la');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.a_tok'))), 1,
  'GET 3: a previa continua la');
select is((
  select display_name || '|' || category::text from public.read_professional_indication(current_setting('test.a_tok'))
), 'Maria Encanadora|casa_e_reformas', 'a previa traz o nome e a categoria do proprio profissional');
select is((
  select city_name from public.read_professional_indication(current_setting('test.a_tok'))
), current_setting('test.cidade1'), 'a previa traz a cidade');
reset role;
select is((
  select i.ctid::text || '|' || md5(i::text) from private.professional_indications i
  where id = current_setting('test.a_id')::uuid
), current_setting('test.antes'), 'tres GETs seguidos nao alteram a linha (nem a versao fisica dela: o ctid nao muda)');
select is((
  select status from private.professional_indications where id = current_setting('test.a_id')::uuid
), 'pending_consent', 'abrir o link nao decide nada: segue pendente');
select is((select count(*)::integer from public.indicated_businesses), 0,
  'abrir o link nao cria ficha');

-- Token malformado, desconhecido e maiúsculo.
select pg_temp.agir_como('anon');
select is((select count(*)::integer from public.read_professional_indication('abc')), 0,
  'token malformado: sem previa');
select is((select count(*)::integer from public.read_professional_indication(repeat('0', 64))), 0,
  'token desconhecido: sem previa');
select is((select count(*)::integer from public.read_professional_indication(null)), 0,
  'token nulo: sem previa');
select is(public.decide_professional_indication('abc', true), 'not_found', 'token malformado: decidir nao acha');
select is(public.decide_professional_indication(repeat('0', 64), true), 'not_found',
  'token desconhecido: decidir nao acha');
select is((select count(*)::integer from public.read_professional_indication(upper(current_setting('test.a_tok')))), 1,
  'o token vale em maiusculas (mesmo digest)');

-- ── Expiração: 14 dias; expirado responde igual a inexistente.
reset role;
update private.professional_indications set created_at = now() - interval '13 days 23 hours'
where id = current_setting('test.a_id')::uuid;
select pg_temp.agir_como('anon');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.a_tok'))), 1,
  'com 13 dias e 23 horas o link ainda vale');
reset role;
update private.professional_indications set created_at = now() - interval '14 days'
where id = current_setting('test.a_id')::uuid;
select pg_temp.agir_como('anon');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.a_tok'))), 0,
  'com 14 dias o link expira: a previa some');
select is(public.decide_professional_indication(current_setting('test.a_tok'), true), 'not_found',
  'token expirado responde not_found, igual a token inexistente');
select is(
  public.decide_professional_indication(current_setting('test.a_tok'), true),
  public.decide_professional_indication(repeat('f', 64), true),
  'a resposta do expirado e identica a do inexistente'
);
reset role;
select is((select count(*)::integer from public.indicated_businesses), 0,
  'decidir token expirado nao cria ficha');
select is((select count(*)::integer from private.professional_indications where id = current_setting('test.a_id')::uuid), 1,
  'o expirado ainda esta na tabela ate a purga (so e tratado como inexistente)');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.list_my_professional_indications()), 1,
  'quem indicou nao ve mais a pendencia expirada');

-- ── Purga de 14 dias.
reset role;
select pg_temp.indicar('10000000-0000-4000-8000-000000000002', 'fresca', 'Pedro Pintor', '92977770001');
select pg_temp.indicar('10000000-0000-4000-8000-000000000002', 'limite', 'Ana Costureira', '92977770002');
select pg_temp.indicar('10000000-0000-4000-8000-000000000002', 'velha', 'Rui Chaveiro', '92977770003');
update private.professional_indications set created_at = now() - interval '14 days'
where id = current_setting('test.limite_id')::uuid;
update private.professional_indications set created_at = now() - interval '30 days'
where id = current_setting('test.velha_id')::uuid;
select pg_temp.agir_como('anon');
select throws_ok($$ select private.purge_stale_professional_indications() $$, '42501', null,
  'anonimo nao executa a purga');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok($$ select private.purge_stale_professional_indications() $$, '42501', null,
  'membro nao executa a purga');
reset role;
select is(private.purge_stale_professional_indications(), 3::bigint,
  'a purga apaga as tres pendencias com 14 dias ou mais (a de 14 dias exatos, a de 30 e a que expirou antes)');
select is((
  select count(*)::integer from private.professional_indications
  where id in (current_setting('test.a_id')::uuid, current_setting('test.limite_id')::uuid,
               current_setting('test.velha_id')::uuid)
), 0, 'as velhas sumiram da tabela, com nome e telefone');
select is((
  select count(*)::integer from private.professional_indications
  where id = current_setting('test.fresca_id')::uuid
), 1, 'a pendencia recente fica');
select is(private.purge_stale_professional_indications(), 0::bigint, 'a purga e idempotente');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.list_my_professional_indications()), 1,
  'a lista de quem indicou mantem so a pendencia recente (a purgada some)');

-- ── Recusar apaga a linha (POST).
reset role;
select pg_temp.indicar('10000000-0000-4000-8000-000000000001', 'rec', 'Lia Doceira', '92966660001');
select pg_temp.agir_como('anon');
select is(public.decide_professional_indication(current_setting('test.rec_tok'), false), 'refused',
  'POST recusar responde refused');
reset role;
select is((
  select count(*)::integer from private.professional_indications where id = current_setting('test.rec_id')::uuid
), 0, 'recusar apaga a linha');
select is((
  select count(*)::integer from private.professional_indications where contact_phone = '92966660001'
), 0, 'o telefone de quem recusou nao fica no banco');
select is((select count(*)::integer from public.indicated_businesses), 0, 'recusar nao cria ficha');
select pg_temp.agir_como('anon');
select is(public.decide_professional_indication(current_setting('test.rec_tok'), true), 'not_found',
  'o token recusado nao aceita depois: responde como inexistente');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.rec_tok'))), 0,
  'o token recusado nao tem mais previa');

-- ── Aceitar cria a ficha visível na cidade.
reset role;
select pg_temp.indicar('10000000-0000-4000-8000-000000000001', 'ok1', 'Davi Marceneiro', '92955550001');
select pg_temp.agir_como('anon');
select is(public.decide_professional_indication(current_setting('test.ok1_tok'), true), 'accepted',
  'POST aceitar responde accepted');
reset role;
select is((select count(*)::integer from public.indicated_businesses where is_deleted = false), 1,
  'aceitar cria a ficha');
select is((
  select b.display_name || '|' || b.category::text || '|' || b.contact_phone || '|' || b.locality_id::text
  from public.indicated_businesses b
), 'Davi Marceneiro|casa_e_reformas|92955550001|00000000-0000-4000-8000-000000000001',
  'a ficha leva nome, categoria, telefone e a cidade da indicacao');
select is((
  select status || '|' || coalesce(display_name, 'nulo') || '|' || coalesce(contact_phone, 'nulo')
         || '|' || coalesce(encode(token_digest, 'hex'), 'nulo')
  from private.professional_indications where id = current_setting('test.ok1_id')::uuid
), 'accepted|nulo|nulo|nulo', 'aceita: o pendente perde nome, telefone e digest (o token morre)');
select ok((
  select business_id = (select id from public.indicated_businesses) and accepted_at is not null
  from private.professional_indications where id = current_setting('test.ok1_id')::uuid
), 'a indicacao aceita aponta para a ficha e guarda o instante do consentimento');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((select display_name from public.indicated_businesses), 'Davi Marceneiro',
  'membro da cidade ve a ficha aceita');
select is(public.get_indicated_business_phone((select id from public.indicated_businesses)), '92955550001',
  'membro da cidade le o telefone da ficha aceita (o profissional consentiu)');
select throws_ok($$ select contact_phone from public.indicated_businesses $$, '42501', null,
  'o telefone nao sai pela leitura direta da ficha, so pela RPC');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.indicated_businesses), 1,
  'quem indicou tambem ve a ficha aceita, como qualquer membro da cidade');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select is((select count(*)::integer from public.indicated_businesses), 0,
  'membro de outra cidade nao ve a ficha');
reset role;
select set_config('test.ficha', (select id::text from public.indicated_businesses), true);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select is(public.get_indicated_business_phone(current_setting('test.ficha')::uuid), null,
  'membro de outra cidade nao le o telefone da ficha');
select pg_temp.agir_como('anon');
select throws_ok($$ select id from public.indicated_businesses $$, '42501', null,
  'anonimo nao le a ficha');
select throws_ok(
  $$ select public.get_indicated_business_phone(current_setting('test.ficha')::uuid) $$, '42501', null,
  'anonimo nao executa a RPC do telefone');
select is(public.decide_professional_indication(current_setting('test.ok1_tok'), true), 'not_found',
  'o token aceito nao decide de novo: responde como inexistente');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.ok1_tok'))), 0,
  'o token aceito nao tem mais previa');
reset role;
select is((select count(*)::integer from public.indicated_businesses), 1, 'decidir de novo nao duplica a ficha');

-- Liga em vez de criar: mesmo telefone, mesma cidade, outra pessoa indicando.
select pg_temp.indicar('10000000-0000-4000-8000-000000000002', 'liga', 'David Marceneiro Jr', '92955550001');
select pg_temp.agir_como('anon');
select is(public.decide_professional_indication(current_setting('test.liga_tok'), true), 'accepted',
  'segunda indicacao do mesmo telefone tambem aceita');
reset role;
select is((select count(*)::integer from public.indicated_businesses), 1,
  'o aceite liga a ficha que ja existe para o mesmo telefone, sem duplicar');
select is((select display_name from public.indicated_businesses), 'Davi Marceneiro',
  'a ficha ligada mantem o nome original');
select is((
  select business_id from private.professional_indications where id = current_setting('test.liga_id')::uuid
), current_setting('test.ficha')::uuid, 'a segunda indicacao fica ligada a mesma ficha');
-- Outra cidade, mesmo telefone: ficha propria.
select pg_temp.indicar('10000000-0000-4000-8000-000000000003', 'outra', 'Davi Marceneiro', '92955550001');
select pg_temp.agir_como('anon');
select is(public.decide_professional_indication(current_setting('test.outra_tok'), true), 'accepted',
  'a mesma pessoa pode ser aceita em outra cidade');
reset role;
select is((select count(*)::integer from public.indicated_businesses), 2,
  'a ficha e por cidade: o mesmo telefone em outra cidade e outra ficha');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select is((select locality_id from public.indicated_businesses),
  '00000000-0000-4000-8000-000000000002'::uuid, 'a cidade 2 so ve a ficha da cidade 2');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((select locality_id from public.indicated_businesses),
  '00000000-0000-4000-8000-000000000001'::uuid, 'a cidade 1 so ve a ficha da cidade 1');

-- Ficha removida pelo operador some para todos e o aceite posterior continua removido.
reset role;
update public.indicated_businesses set is_deleted = true where id = current_setting('test.ficha')::uuid;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((select count(*)::integer from public.indicated_businesses), 0,
  'ficha removida pelo operador some para a cidade');
select is(public.get_indicated_business_phone(current_setting('test.ficha')::uuid), null,
  'ficha removida nao entrega telefone');
reset role;
select pg_temp.indicar('10000000-0000-4000-8000-000000000002', 'volta', 'Davi Marceneiro', '92955550001');
select pg_temp.agir_como('anon');
select is(public.decide_professional_indication(current_setting('test.volta_tok'), true), 'accepted',
  'aceitar de novo um telefone removido responde accepted (sem oraculo)');
reset role;
select is((
  select is_deleted from public.indicated_businesses where id = current_setting('test.ficha')::uuid
), true, 'mas a decisao do operador vale: a ficha removida nao volta');

-- Quem indicou, com sessão, não decide a própria indicação.
select pg_temp.indicar('10000000-0000-4000-8000-000000000001', 'proprio', 'Teo Eletricista', '92944440001');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select public.decide_professional_indication(current_setting('test.proprio_tok'), true) $$,
  '42501', 'the indicated professional decides', 'quem indicou nao aceita a propria indicacao com sessao');
select throws_ok(
  $$ select public.decide_professional_indication(current_setting('test.proprio_tok'), false) $$,
  '42501', 'the indicated professional decides', 'nem recusa a propria indicacao com sessao');
reset role;
select is((
  select status from private.professional_indications where id = current_setting('test.proprio_id')::uuid
), 'pending_consent', 'a tentativa de quem indicou nao muda a linha');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select is(public.decide_professional_indication(current_setting('test.proprio_tok'), false), 'refused',
  'um membro qualquer, com o token na mao, e o profissional: pode decidir');

-- ── Limite de pendências e veto de conta suspensa.
reset role;
delete from private.professional_indications;
select pg_temp.indicar('10000000-0000-4000-8000-000000000001', 'l1', 'Pessoa Um', '92933330001');
select pg_temp.indicar('10000000-0000-4000-8000-000000000001', 'l2', 'Pessoa Dois', '92933330002');
select pg_temp.indicar('10000000-0000-4000-8000-000000000001', 'l3', 'Pessoa Tres', '92933330003');
select pg_temp.indicar('10000000-0000-4000-8000-000000000001', 'l4', 'Pessoa Quatro', '92933330004');
select pg_temp.indicar('10000000-0000-4000-8000-000000000001', 'l5', 'Pessoa Cinco', '92933330005');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select * from public.create_professional_indication('Pessoa Seis', '92933330006', 'pets') $$,
  '54000', 'too many pending indications', 'a sexta pendencia aberta e recusada pelo limite');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select lives_ok(
  $$ select * from public.create_professional_indication('Pessoa Seis', '92933330006', 'pets') $$,
  'o limite e por pessoa: outro membro indica normalmente');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is(public.withdraw_professional_indication(current_setting('test.l1_id')::uuid), false,
  'quem nao indicou nao retira a pendencia dos outros');
reset role;
select is((select count(*)::integer from private.professional_indications where id = current_setting('test.l1_id')::uuid), 1,
  'a pendencia de outra pessoa continua la');
select pg_temp.agir_como('anon');
select throws_ok($$ select public.withdraw_professional_indication(gen_random_uuid()) $$, '42501', null,
  'anonimo nao retira indicacao');
-- Suspensa no limite: recebe o veto, nao o limite.
reset role;
insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000001');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select * from public.create_professional_indication('Pessoa Sete', '92933330007', 'pets') $$,
  '42501', 'account cannot write content', 'conta suspensa nao indica: recebe o veto, nao o limite');
select is(public.withdraw_professional_indication(current_setting('test.l5_id')::uuid), true,
  'conta suspensa ainda retira a propria pendencia (apagar dado de terceiro nao e vetado)');
-- O link de quem foi suspenso depois morre.
select pg_temp.agir_como('anon');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.l1_tok'))), 0,
  'link de conta suspensa: sem previa');
select is(public.decide_professional_indication(current_setting('test.l1_tok'), true), 'not_found',
  'link de conta suspensa: nao decide, responde como inexistente');
reset role;
select is((select count(*)::integer from public.indicated_businesses where contact_phone = '92933330001'), 0,
  'link de conta suspensa nao cria ficha');
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000001';
select pg_temp.agir_como('anon');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.l1_tok'))), 1,
  'tirada a suspensao, o link volta a valer');
-- Exclusão de conta pedida: veto e link morto.
reset role;
insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000001', now() + interval '30 days');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select * from public.create_professional_indication('Pessoa Oito', '92933330008', 'pets') $$,
  '42501', 'account cannot write content', 'conta com exclusao pedida nao indica');
select pg_temp.agir_como('anon');
select is((select count(*)::integer from public.read_professional_indication(current_setting('test.l2_tok'))), 0,
  'link de conta com exclusao pedida: sem previa');
select is(public.decide_professional_indication(current_setting('test.l2_tok'), true), 'not_found',
  'link de conta com exclusao pedida: nao decide');
reset role;
delete from public.account_deletion_requests where user_id = '10000000-0000-4000-8000-000000000001';
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is(public.withdraw_professional_indication(current_setting('test.l1_id')::uuid), true,
  'quem indicou retira a propria pendencia e abre vaga');
select lives_ok(
  $$ select * from public.create_professional_indication('Pessoa Nove', '92933330009', 'pets') $$,
  'com a vaga aberta, a pessoa indica de novo');
reset role;

-- ── Pedido "Assumir ou remover": responde igual, com ou sem dono.
delete from private.professional_indications;
delete from public.indicated_businesses;
insert into public.indicated_businesses (id, locality_id, display_name, category, contact_phone)
values
  ('b0000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   'Ficha Indicada Um', 'pets', '92922220001'),
  ('b0000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001',
   'Ficha Indicada Dois', 'pets', '92922220002'),
  ('b0000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001',
   'Ficha Indicada Tres', 'pets', '92922220003'),
  ('b0000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001',
   'Ficha Indicada Quatro', 'pets', '92922220004'),
  ('b0000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001',
   'Ficha Indicada Cinco', 'pets', '92922220005'),
  ('b0000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001',
   'Ficha Indicada Seis', 'pets', '92922220006');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select set_config(
  'test.negocio_com_dono',
  public.create_member_business_page('Marmitas da Ju', 'alimentacao', 'Comida caseira')::text,
  true
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select lives_ok(
  $$ select public.request_business_claim(
       'b0000000-0000-4000-8000-000000000001', 'claim', '92 90000-0001', 'Sou eu') $$,
  'membro pede para assumir uma ficha indicada (sem dono)');
select lives_ok(
  $$ select public.request_business_claim(current_setting('test.negocio_com_dono')::uuid, 'claim', null, null) $$,
  'membro pede para assumir um negocio que tem dono');
select is(
  pg_typeof(public.request_business_claim('b0000000-0000-4000-8000-000000000001', 'claim', null, null))::text,
  pg_typeof(public.request_business_claim(current_setting('test.negocio_com_dono')::uuid, 'claim', null, null))::text,
  'a resposta tem a mesma forma com dono e sem dono'
);
select ok(
  public.request_business_claim('b0000000-0000-4000-8000-000000000001', 'claim', null, null)::text
  is not distinct from
  public.request_business_claim(current_setting('test.negocio_com_dono')::uuid, 'claim', null, null)::text,
  'a resposta e o mesmo valor com dono e sem dono: o pedido nao revela se ha dono'
);
select lives_ok(
  $$ select public.request_business_claim(gen_random_uuid(), 'remove', null, null) $$,
  'ficha que nao existe responde igual (sem erro)');
reset role;
select is((select count(*)::integer from private.business_claim_requests), 2,
  'so os dois pedidos de ficha visivel foram gravados; repeticao e ficha inexistente nao gravam');
select is((
  select count(*)::integer from private.business_claim_requests
  where business_id = 'b0000000-0000-4000-8000-000000000001'
    and requester_user_id = '10000000-0000-4000-8000-000000000002'
    and kind = 'claim' and contact = '92 90000-0001' and status = 'open'
), 1, 'o pedido guarda quem pediu, o tipo e o contato de retorno');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select lives_ok(
  $$ select public.request_business_claim('b0000000-0000-4000-8000-000000000001', 'remove', null, null) $$,
  'membro de outra cidade pede para remover: responde igual');
reset role;
select is((select count(*)::integer from private.business_claim_requests), 2,
  'o pedido de quem nao ve a ficha e descartado em silencio');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select lives_ok(
  $$ select public.request_business_claim(current_setting('test.negocio_com_dono')::uuid, 'remove', null, 'Quero fechar') $$,
  'a dona do negocio pede para remover o proprio');
select throws_ok(
  $$ select public.request_business_claim('b0000000-0000-4000-8000-000000000001', 'bloquear', null, null) $$,
  '22023', 'invalid business request', 'tipo de pedido fora de assumir ou remover e recusado');
select throws_ok(
  $$ select public.request_business_claim('b0000000-0000-4000-8000-000000000001', 'claim', null, repeat('x', 501)) $$,
  '22023', 'invalid business request', 'mensagem acima de 500 caracteres e recusada');
select pg_temp.agir_como('anon');
select throws_ok(
  $$ select public.request_business_claim('b0000000-0000-4000-8000-000000000001', 'claim', null, null) $$,
  '42501', null, 'anonimo nao pede para assumir');
select throws_ok($$ select * from private.business_claim_requests $$, '42501', null,
  'anonimo nao le os pedidos');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok($$ select * from private.business_claim_requests $$, '42501', null,
  'membro nao le os pedidos de ninguem, nem os proprios');
select throws_ok($$ select * from public.list_business_claim_requests() $$, '42501', null,
  'membro nao executa a fila do operador');
-- Teto de 5 pedidos abertos por pessoa.
select lives_ok($$ select public.request_business_claim('b0000000-0000-4000-8000-000000000002', 'claim', null, null) $$, 'pedido 3');
select lives_ok($$ select public.request_business_claim('b0000000-0000-4000-8000-000000000003', 'claim', null, null) $$, 'pedido 4');
select lives_ok($$ select public.request_business_claim('b0000000-0000-4000-8000-000000000004', 'claim', null, null) $$, 'pedido 5');
select throws_ok(
  $$ select public.request_business_claim('b0000000-0000-4000-8000-000000000005', 'claim', null, null) $$,
  '54000', 'too many open business requests', 'o sexto pedido aberto da mesma pessoa e recusado pelo teto');
-- Suspensa: veto.
reset role;
insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000004');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select throws_ok(
  $$ select public.request_business_claim('b0000000-0000-4000-8000-000000000006', 'claim', null, null) $$,
  '42501', 'account cannot write content', 'conta suspensa nao pede para assumir');
reset role;
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000004';
select is((select count(*)::integer from public.list_business_claim_requests()), 6,
  'a fila do operador lista os pedidos abertos (dono do banco)');
select is((
  select business_name from public.list_business_claim_requests()
  where business_id = 'b0000000-0000-4000-8000-000000000001'
), 'Ficha Indicada Um', 'a fila traz o nome da ficha indicada');

-- ── Limite por IP: so service_role consome; 3 chamadas com teto 2.
select ok(
  public.indicacao_limite_ip('link', repeat('a', 64), 2, 600)
  and public.indicacao_limite_ip('link', repeat('a', 64), 2, 600),
  'as duas primeiras chamadas cabem no teto');
select is(public.indicacao_limite_ip('link', repeat('a', 64), 2, 600), false,
  'a terceira estoura o limite da janela');
select is(public.indicacao_limite_ip('link', repeat('b', 64), 2, 600), true,
  'outra chave tem a propria conta');
select is(public.indicacao_limite_ip('assumir', repeat('a', 64), 2, 600), true,
  'o escopo e separado: assumir nao herda a conta do link');
update private.indicacao_limits set window_start = now() - interval '11 minutes'
where scope = 'link' and key_hash = repeat('a', 64);
select is(public.indicacao_limite_ip('link', repeat('a', 64), 2, 600), true,
  'janela vencida zera a conta');
select throws_ok($$ select public.indicacao_limite_ip('outro', repeat('a', 64), 2, 600) $$, '22023', null,
  'escopo desconhecido e recusado');
select throws_ok($$ select public.indicacao_limite_ip('link', 'nao-e-hmac', 2, 600) $$, '22023', null,
  'chave que nao e HMAC em hexadecimal e recusada (o IP nunca chega em claro)');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok($$ select public.indicacao_limite_ip('link', repeat('c', 64), 2, 600) $$, '42501', null,
  'membro nao consome nem le o limitador');
select pg_temp.agir_como('anon');
select throws_ok($$ select public.indicacao_limite_ip('link', repeat('c', 64), 2, 600) $$, '42501', null,
  'anonimo nao consome o limitador');

select * from finish();
rollback;
