-- "Perguntas que sempre voltam": o que entra, a ordem e o que fica de fora.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

\ir fixtures/foundation.inc
-- O banco local pode ter sobras de E2E na mesma cidade.
delete from public.recommendation_requests;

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
create function pg_temp.voltam(p_cidade integer default 1)
returns text language sql as $$
  select string_agg(title, ',') from public.list_recurring_questions(
    ('00000000-0000-4000-8000-00000000000' || p_cidade)::uuid)
$$;

insert into auth.users(id, email)
select ('10000000-0000-4000-8000-0000000000' || n)::uuid, 'volta-' || n || '@example.invalid'
from generate_series(11, 14) n;
insert into public.locality_memberships(user_id, locality_id)
select ('10000000-0000-4000-8000-0000000000' || n)::uuid, '00000000-0000-4000-8000-000000000001'
from generate_series(11, 14) n;

insert into public.recommendation_requests(id, author_id, locality_id, title, body)
select ('30000000-0000-4000-8000-00000000000' || n)::uuid, '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001', titulo, ''
from (values (1, 'Respondida por tres'), (2, 'Respondida por uma'), (3, 'Com resumo'),
  (4, 'Seguida sem resposta'), (5, 'Seguida e respondida')) v(n, titulo);

insert into public.provider_profiles(id, display_name, category, listing_source, contact_phone, contact_is_public)
values ('90000000-0000-4000-8000-000000000001', 'Clima bom', 'casa_e_reformas', 'seed_whatsapp', '+5592981110001', true);
insert into public.provider_reach(provider_id, scope_type, scope_id, source, active)
values ('90000000-0000-4000-8000-000000000001', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true);

insert into public.recommendation_replies(request_id, author_id, body)
select '30000000-0000-4000-8000-000000000001', ('10000000-0000-4000-8000-0000000000' || n)::uuid, 'Resposta'
from generate_series(11, 13) n;
insert into public.recommendation_replies(request_id, author_id, body, provider_id) values
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000011', 'Resposta', null),
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000011', 'Indico este', '90000000-0000-4000-8000-000000000001');
insert into public.question_summaries(request_id, body)
values ('30000000-0000-4000-8000-000000000003', 'Resumo escrito pela equipe.');
insert into public.recommendation_saves(request_id, user_id)
select ('30000000-0000-4000-8000-00000000000' || q)::uuid, ('10000000-0000-4000-8000-0000000000' || n)::uuid
from generate_series(11, 14) n, unnest(array[4, 5]) q;

select pg_temp.agir('anon');
select throws_ok($$ select pg_temp.voltam() $$, '42501', null, 'anonimo nao le');

select pg_temp.agir('02');
select is(pg_temp.voltam(), 'Seguida e respondida,Respondida por tres,Com resumo',
  'entra o que tres familias acompanham ou respondem e o que tem resumo, na ordem de interesse');
select results_eq($$ select business_count, business_id, business_name from public.list_recurring_questions('00000000-0000-4000-8000-000000000001') limit 1 $$,
  $$ values (1, '90000000-0000-4000-8000-000000000001'::uuid, 'Clima bom') $$, 'traz o negocio citado');
select is((select reply_count from public.list_recurring_questions('00000000-0000-4000-8000-000000000001') where has_summary),
  0, 'resumo nao vira resposta de familia');
select is(pg_temp.voltam(2), null, 'outra cidade nao aparece');

insert into public.hidden_questions(request_id, user_id)
values ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select is(pg_temp.voltam(), 'Seguida e respondida,Com resumo', 'pergunta ocultada some so para quem ocultou');

select pg_temp.agir('03');
select is(pg_temp.voltam(), null, 'membro de outra cidade nao le');

reset role;
update public.provider_profiles set is_deleted = true;
select pg_temp.agir('04');
select is((select business_count from public.list_recurring_questions('00000000-0000-4000-8000-000000000001') limit 1),
  0, 'negocio fora do ar nao conta');

reset role;
update public.recommendation_replies set is_deleted = true
where author_id = '10000000-0000-4000-8000-000000000013';
select pg_temp.agir('04');
select is(pg_temp.voltam(), 'Seguida e respondida,Com resumo', 'resposta removida nao conta');

reset role;
update public.recommendation_requests set is_deleted = true
where id = '30000000-0000-4000-8000-000000000005';
select pg_temp.agir('04');
select is(pg_temp.voltam(), 'Com resumo', 'pergunta removida some');

reset role;
insert into public.recommendation_requests(author_id, locality_id, title, body)
select '10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Outra com resumo ' || n, ''
from generate_series(1, 9) n;
insert into public.question_summaries(request_id, body)
select id, 'Resumo escrito pela equipe.' from public.recommendation_requests where title like 'Outra com%';
select pg_temp.agir('04');
select is((select count(*) from public.list_recurring_questions('00000000-0000-4000-8000-000000000001')), 6::bigint, 'no maximo seis');
select is((select count(distinct id) from public.list_recurring_questions('00000000-0000-4000-8000-000000000001')), 6::bigint, 'sem repetir');

select * from finish();
rollback;
