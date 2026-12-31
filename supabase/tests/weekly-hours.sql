-- Horário por dia da semana (20261231170000). Execução somente em Supabase LOCAL.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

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

select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select set_config(
  'test.negocio',
  public.create_member_business_page('Marmitas da Ju', 'alimentacao', 'Comida caseira')::text,
  true
);

select lives_ok(
  $$ select public.set_provider_weekly_hours(
       current_setting('test.negocio')::uuid, '{"1": [[480, 720], [780, 1080]], "6": [[1080, 120]]}') $$,
  'dono grava os dias e as horas');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is(
  (select weekly_hours -> '1' -> 0 ->> 0 from public.provider_profiles
    where id = current_setting('test.negocio')::uuid),
  '480', 'quem ve a pagina le o horario');
select throws_ok(
  $$ select public.set_provider_weekly_hours(current_setting('test.negocio')::uuid, null) $$,
  '42501', null, 'outra pessoa nao grava');
select pg_temp.agir_como('anon');
select throws_ok(
  $$ select public.set_provider_weekly_hours(current_setting('test.negocio')::uuid, null) $$,
  '42501', null, 'anonimo nao grava');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select public.set_provider_weekly_hours(current_setting('test.negocio')::uuid, '{"7": [[0, 60]]}') $$,
  '22023', null, 'dia inexistente e recusado');
select throws_ok(
  $$ select public.set_provider_weekly_hours(current_setting('test.negocio')::uuid, '{"1": [[60, 60]]}') $$,
  '22023', null, 'faixa vazia e recusada');
select lives_ok(
  $$ select public.set_provider_weekly_hours(current_setting('test.negocio')::uuid, '{}') $$,
  'semana vazia apaga');
reset role;
select is(
  (select weekly_hours from public.provider_profiles where id = current_setting('test.negocio')::uuid),
  null::jsonb, 'e fica nula');

select * from finish();
rollback;
