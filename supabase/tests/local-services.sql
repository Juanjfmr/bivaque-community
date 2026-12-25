-- Saúde e escolas: só membro da cidade lê; ninguém escreve pelo cliente.
begin;

create extension if not exists pgtap with schema extensions;
select plan(7);

\ir fixtures/foundation.inc

insert into public.local_services
  (locality_id, source_key, kind, name, service_type, source, source_date, search_text)
values ('00000000-0000-4000-8000-000000000001', 'cnes-1', 'health', 'Clínica de teste',
  'Clínica', 'fixture', '2026-12-22', 'clinica');

select is(has_table_privilege('authenticated', 'public.local_services', 'INSERT'), false,
  'authenticated nao insere');
select is(has_table_privilege('authenticated', 'public.local_services', 'UPDATE'), false,
  'authenticated nao altera');
select is(has_table_privilege('authenticated', 'public.local_services', 'DELETE'), false,
  'authenticated nao apaga');
select is(has_table_privilege('anon', 'public.local_services', 'SELECT'), false,
  'anonimo nao le');
select ok(
  (select relrowsecurity and relforcerowsecurity from pg_class
    where oid = 'public.local_services'::regclass),
  'RLS habilitada e forcada');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is((select count(*) from public.local_services), 1::bigint, 'membro da cidade le');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select is((select count(*) from public.local_services), 0::bigint, 'membro de outra cidade nao le');

select * from finish();
rollback;
