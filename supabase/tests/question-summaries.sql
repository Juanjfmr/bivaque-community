-- Resumo do Bivaque: lê quem lê a pergunta; ninguém escreve pelo cliente.
begin;

create extension if not exists pgtap with schema extensions;
select plan(10);

\ir fixtures/foundation.inc

insert into public.recommendation_requests (id, author_id, locality_id, title, body)
values ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001', 'Pergunta de teste', 'Corpo da pergunta de teste');
insert into public.question_summaries (request_id, body)
values ('30000000-0000-4000-8000-000000000001', 'Resumo de teste da equipe');

select is(has_table_privilege('authenticated', 'public.question_summaries', 'INSERT'), false,
  'authenticated nao insere');
select is(has_table_privilege('authenticated', 'public.question_summaries', 'UPDATE'), false,
  'authenticated nao altera');
select is(has_table_privilege('authenticated', 'public.question_summaries', 'DELETE'), false,
  'authenticated nao apaga');
select is(has_table_privilege('anon', 'public.question_summaries', 'SELECT'), false,
  'anonimo nao le');
select is(has_column_privilege('service_role', 'public.recommendation_requests', 'title', 'INSERT'), true,
  'a carga cria a pergunta');
select is(has_column_privilege('service_role', 'public.recommendation_requests', 'id', 'INSERT'), false,
  'a carga nao escolhe o id');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.question_summaries), 1::bigint, 'membro da cidade le');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select is((select count(*) from public.question_summaries), 0::bigint, 'outra cidade nao le');

reset role;
select throws_ok(
  $$update public.question_summaries set source_url = 'https://exemplo.invalid'$$,
  '23514', null, 'fonte sem nome e recusada');
select throws_ok(
  $$update public.question_summaries set business_term = 'split'$$,
  '23514', null, 'termo sem categoria e recusado');

select * from finish();
rollback;
