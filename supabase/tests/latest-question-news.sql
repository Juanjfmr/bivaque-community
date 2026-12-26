-- "Desde a sua última visita": prioridade, recorte da cidade e o que fica de fora.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

\ir fixtures/foundation.inc
-- O banco local pode ter sobras de E2E na mesma cidade.
delete from public.recommendation_replies;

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
create function pg_temp.novidade(p_desde interval default interval '1 day', p_cidade integer default 1)
returns text language sql as $$
  select reason || ':' || title from public.latest_question_news(
    ('00000000-0000-4000-8000-00000000000' || p_cidade)::uuid, now() - p_desde)
$$;

insert into public.recommendation_requests(id, author_id, locality_id, title, body) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Pergunta minha', ''),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'Pergunta seguida', ''),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'Pergunta da cidade', ''),
  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002', 'Pergunta de fora', '');
insert into public.recommendation_replies(id, request_id, author_id, body, created_at) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'Resposta um', now() - interval '3 hours'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Resposta dois', now() - interval '2 hours'),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'Resposta tres', now() - interval '1 hour'),
  ('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', 'Resposta de fora', now() - interval '1 hour');
insert into public.recommendation_saves(request_id, user_id) values
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');

select pg_temp.agir('anon');
select throws_ok($$ select pg_temp.novidade() $$, '42501', null, 'anonimo nao le');

select pg_temp.agir('01');
select is(pg_temp.novidade(), 'minha:Pergunta minha', 'a propria pergunta vem primeiro, mesmo sendo a mais antiga');
select is(pg_temp.novidade(interval '150 minutes'), 'seguida:Pergunta seguida', 'depois a que a pessoa segue');
select is(pg_temp.novidade(interval '90 minutes'), 'cidade:Pergunta da cidade', 'depois a da cidade');
select is(pg_temp.novidade(interval '10 minutes'), null, 'nada novo desde a visita');
select is(pg_temp.novidade(interval '1 day', 2), null, 'outra cidade nao aparece');

insert into public.hidden_questions(request_id, user_id)
values ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001');
select is(pg_temp.novidade(interval '90 minutes'), null, 'pergunta que a pessoa ocultou fica de fora');

select pg_temp.agir('02');
select is(pg_temp.novidade(), null, 'a propria resposta nao e novidade');

reset role;
insert into public.dm_blocks(blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select pg_temp.agir('01');
select is(pg_temp.novidade(), null, 'resposta de quem a pessoa bloqueou fica de fora');

reset role;
delete from public.dm_blocks where blocker_user_id = '10000000-0000-4000-8000-000000000001';
update public.recommendation_replies set is_deleted = true;
select pg_temp.agir('01');
select is(pg_temp.novidade(), null, 'resposta removida fica de fora');

reset role;
update public.recommendation_replies set is_deleted = false, created_at = now() - interval '70 days';
select pg_temp.agir('01');
select is(pg_temp.novidade(interval '300 days'), null, 'o teto e de 60 dias');

select * from finish();
rollback;
