-- Lista de saúde e escolas: quem procura, o que os filtros cortam e quem não lê.
begin;

create extension if not exists pgtap with schema extensions;
select plan(23);

\ir fixtures/foundation.inc

insert into public.local_services
  (locality_id, source_key, kind, name, service_type, specialties, neighborhood,
   takes_sus, is_public, source, source_date, offer_text, search_text)
values
  ('00000000-0000-4000-8000-000000000001', 'cnes-1', 'health', 'Clínica Alfa', 'Clínica',
   '{Pediatra}', 'Centro', false, false, 'fixture', '2026-12-22',
   'clinica pediatra pediatria medico crianca saude particular',
   'clinica alfa centro clinica pediatra pediatria medico crianca saude particular'),
  ('00000000-0000-4000-8000-000000000001', 'cnes-2', 'health', 'Posto Beta', 'Posto de saúde',
   '{Pediatra,Dentista}', 'Flores', true, true, 'fixture', '2026-12-22',
   'posto de saude pediatra dentista postinho saude sus publico',
   'posto beta flores posto de saude pediatra dentista postinho saude sus publico'),
  ('00000000-0000-4000-8000-000000000001', 'cnes-3', 'health', 'Laboratório Pediatra Feliz',
   'Exames e diagnóstico', '{}', 'Bairro Inventado', false, false, 'fixture', '2026-12-22',
   'exames e diagnostico saude particular',
   'laboratorio pediatra feliz bairro inventado exames e diagnostico saude particular'),
  ('00000000-0000-4000-8000-000000000001', 'inep-1', 'school', 'Escola Gama', 'Escola municipal',
   '{Creche}', 'Centro', false, true, 'fixture', '2026-12-22',
   'escola municipal creche escola colegio publico',
   'escola gama centro escola municipal creche escola colegio publico');

insert into public.neighborhoods (locality_id, name, center_lat, center_lng)
  values ('00000000-0000-4000-8000-000000000001', 'Centro', -3.1, -60),
         ('00000000-0000-4000-8000-000000000001', 'Flores', -3.1, -60)
  on conflict do nothing;

select is(has_function_privilege('anon',
  'public.search_local_services(uuid,text[],text,text,text,boolean,text,integer,integer)',
  'EXECUTE'), false, 'visitante nao chama a lista');
select is((select prosecdef from pg_proc where proname = 'search_local_services'), false,
  'a lista le como quem chama, sob RLS');

create function pg_temp.lista(terms text[], kind text default null, faz text default null,
  bairro text default null, publica boolean default false, perto text default null,
  lim integer default 30, pulo integer default 0)
returns jsonb language sql as $$
  select public.search_local_services('00000000-0000-4000-8000-000000000001',
    terms, kind, faz, bairro, publica, perto, lim, pulo);
$$;
create function pg_temp.nomes(lista jsonb) returns text language sql as $$
  select coalesce(string_agg(i ->> 'name', '|' order by n), '')
    from jsonb_array_elements(lista -> 'items') with ordinality as t (i, n);
$$;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(pg_temp.nomes(pg_temp.lista('{pediatra}')),
  'Clínica Alfa|Posto Beta|Laboratório Pediatra Feliz',
  'quem faz vem antes de quem so tem no nome');
select is(pg_temp.nomes(pg_temp.lista('{pediatra}', perto => 'Flores')),
  'Posto Beta|Clínica Alfa|Laboratório Pediatra Feliz', 'o bairro da familia vem primeiro');
select is(pg_temp.nomes(pg_temp.lista('{pediat,centro}')), 'Clínica Alfa',
  'todas as palavras precisam aparecer');
select is((pg_temp.lista('{centro}') ->> 'total')::int, 0, 'so o bairro nao traz lugar');
select is(pg_temp.nomes(pg_temp.lista('{centro}', 'school')), 'Escola Gama',
  'com a area escolhida, o bairro vale');
select is((pg_temp.lista('{de}') ->> 'total')::int, 0, 'palavra curta sozinha nao traz nada');
select is((pg_temp.lista('{}') ->> 'total')::int, 0, 'sem termo e sem area, nada');
select is((pg_temp.lista('{}', 'health') ->> 'total')::int, 3, 'a area sozinha lista tudo dela');
select is(pg_temp.nomes(pg_temp.lista('{}', 'health', 'Dentista')), 'Posto Beta',
  'filtro de especialidade');
select is(pg_temp.nomes(pg_temp.lista('{}', 'health', null, 'Centro')), 'Clínica Alfa',
  'filtro de bairro');
select is(pg_temp.nomes(pg_temp.lista('{}', 'health', null, null, true)), 'Posto Beta',
  'filtro de rede publica');
select is(pg_temp.lista('{}', 'health', 'Dentista') -> 'specialties',
  '[["Pediatra", 2], ["Dentista", 1]]'::jsonb, 'as opcoes contam a lista sem filtro');
select is(pg_temp.lista('{}', 'health') -> 'neighborhoods',
  '[["Centro", 1], ["Flores", 1]]'::jsonb, 'bairro desconhecido nao vira filtro');
select is(jsonb_array_length(pg_temp.lista('{}', 'health', lim => 2) -> 'items'), 2,
  'a pagina corta');
select is(jsonb_array_length(pg_temp.lista('{}', 'health', lim => 2, pulo => 2) -> 'items'), 1,
  'a pagina seguinte continua');
select is((pg_temp.lista('{creche}') ->> 'only_schools')::boolean, true, 'so escolas');
select is((pg_temp.lista(array['%', '.*', 'a(b']) ->> 'total')::int, 0,
  'caractere de padrao nao casa nada');
select is(pg_temp.lista('{pediatra}') -> 'items' -> 0 ? 'phone', false,
  'a lista nao leva telefone');
select is(pg_temp.lista('{pediatra}') -> 'items' -> 0 ? 'address', false,
  'a lista nao leva endereco');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select is((pg_temp.lista('{pediatra}') ->> 'total')::int, 0, 'membro de outra cidade nao le');
select is(pg_temp.lista('{}', 'health') -> 'specialties', '[]'::jsonb,
  'nem pelas contagens dos filtros');

select * from finish();
rollback;
