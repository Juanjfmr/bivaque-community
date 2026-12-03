-- V1-005 (R3): Mudança e relatos.
--
-- Mudança: o desapego ganha mês previsto (MM/AAAA) validado no banco no momento da escrita (mês
-- passado e mês a mais de 24 meses são recusados; nenhuma coluna guarda dia); o endereço de um
-- anúncio de Mudança só existe quando a escolha foi exata (aproximado não guarda o número).
--
-- Relatos: o relato sobre um negócio é uma linha de `reports` (alvo provider_profile). Titular e
-- familiar contam como UM relato aberto por negócio, com recusa uniforme (23505 'duplicate report')
-- que não diz quem relatou; duas famílias distintas abrem revisão com prazo de 24 h na fila do
-- operador; só a categoria `seguranca` oculta o negócio da listagem e da busca, até a decisão do
-- operador; quem relata só lê o próprio relato; conduta e assédio não exigem conversa ou pedido
-- anterior; o veto de conta vem antes dos limites; limite e duplicata não viram oráculo de
-- existência do negócio. A chave de família nunca sai de função privada.
-- Execução somente em Supabase LOCAL: fixtures de exemplo e rollback.
begin;
create extension if not exists pgtap with schema extensions;
select plan(109);

\ir fixtures/foundation.inc

-- Troca o chamador: role authenticated com o sub pedido (ou anon, sem sub).
create function pg_temp.agir_como(p_uid text)
returns void language plpgsql
as $agir$
begin
  reset role;
  if p_uid = 'super' then
    -- Privilegiado: sem sessao. `reset role` sozinho deixaria o sub anterior no GUC, e
    -- auth.uid() ainda devolveria a ultima pessoa.
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claim.role', '', true);
  elsif p_uid = 'anon' then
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

-- Pessoas (todas sintéticas):
--   u1 dona do negócio B1; u2 titular da família 1 e u4 vinculado a ela;
--   u7 titular da família 2 e u8 vinculado a ela; u9 dona de B2; u11 dono de B3;
--   u10 relatora com teto; u12 terceira família; u3 de outra cidade; u5 sem cidade.
insert into auth.users (id, email)
values
  ('10000000-0000-4000-8000-000000000007', 'holder-two@example.invalid'),
  ('10000000-0000-4000-8000-000000000008', 'relative-two@example.invalid'),
  ('10000000-0000-4000-8000-000000000009', 'owner-two@example.invalid'),
  ('10000000-0000-4000-8000-000000000010', 'capped@example.invalid'),
  ('10000000-0000-4000-8000-000000000011', 'owner-three@example.invalid'),
  ('10000000-0000-4000-8000-000000000012', 'family-three@example.invalid'),
  ('10000000-0000-4000-8000-0000000000d1', 'operator@example.invalid');

insert into public.locality_memberships (user_id, locality_id)
values
  ('10000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001');

insert into public.operators (auth_user_id) values ('10000000-0000-4000-8000-0000000000d1');

-- Vínculos aceitos (a FK composta exige o convite aceito pelo próprio familiar).
insert into private.family_invitations (
  id, inviter_user_id, token_digest, invitee_email_digest, expires_at, status,
  accepted_by_user_id, accepted_at
)
values
  ('20000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000002',
   decode(repeat('a1', 32), 'hex'), decode(repeat('b1', 32), 'hex'),
   now() + interval '7 days', 'accepted', '10000000-0000-4000-8000-000000000004', now()),
  ('20000000-0000-4000-8000-0000000000f2', '10000000-0000-4000-8000-000000000007',
   decode(repeat('a2', 32), 'hex'), decode(repeat('b2', 32), 'hex'),
   now() + interval '7 days', 'accepted', '10000000-0000-4000-8000-000000000008', now());
insert into private.family_account_links (invitation_id, holder_user_id, family_user_id)
values
  ('20000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-000000000002',
   '10000000-0000-4000-8000-000000000004'),
  ('20000000-0000-4000-8000-0000000000f2', '10000000-0000-4000-8000-000000000007',
   '10000000-0000-4000-8000-000000000008');

-- Negócios: B1 (dona u1), B2 (dona u9), B3 (dono u11), todos visíveis aos membros da cidade 1.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select set_config('test.b1',
  public.create_member_business_page('Marmitas da Ju', 'alimentacao', 'Comida caseira')::text, true);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000009');
select set_config('test.b2',
  public.create_member_business_page('Eletrica Segura', 'alimentacao', 'Servico eletrico')::text, true);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000011');
select set_config('test.b3',
  public.create_member_business_page('Padaria Tres', 'alimentacao', 'Paes')::text, true);
select pg_temp.agir_como('super');

-- Meses relativos ao fuso de Brasília, o mesmo do gatilho.
select set_config('test.mes_atual',
  to_char((now() at time zone 'America/Sao_Paulo')::date, 'MM/YYYY'), true);
select set_config('test.mes_prox',
  to_char((now() at time zone 'America/Sao_Paulo')::date + interval '1 month', 'MM/YYYY'), true);
select set_config('test.mes_passado',
  to_char((now() at time zone 'America/Sao_Paulo')::date - interval '1 month', 'MM/YYYY'), true);
select set_config('test.mes_mais24',
  to_char((now() at time zone 'America/Sao_Paulo')::date + interval '24 months', 'MM/YYYY'), true);
select set_config('test.mes_mais25',
  to_char((now() at time zone 'America/Sao_Paulo')::date + interval '25 months', 'MM/YYYY'), true);

-- ═══ A. Catálogo ═══════════════════════════════════════════════════════════
select has_column('public', 'listings', 'moving_month', 'listings guarda o mes previsto da mudanca');
select is((
  select count(*)::integer from information_schema.columns
  where table_schema = 'public' and table_name = 'listings'
    and (column_name ilike '%moving%' or column_name ilike '%mudanca%')
), 1, 'a unica coluna de mudanca e moving_month: nenhum dia em coluna nenhuma');
select has_column('public', 'reports', 'category', 'reports guarda a categoria do relato');
select ok((
  select c.relrowsecurity and c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'private' and c.relname = 'report_review_deadlines'
), 'prazos de revisao com RLS habilitada e forcada');
select ok(
  not has_table_privilege('authenticated', 'private.report_review_deadlines', 'select')
  and not has_table_privilege('anon', 'private.report_review_deadlines', 'select')
  and not has_table_privilege('service_role', 'private.report_review_deadlines', 'select')
  and not has_table_privilege('authenticated', 'private.report_review_deadlines', 'insert')
  and not has_table_privilege('authenticated', 'private.report_review_deadlines', 'update'),
  'ninguem alem da funcao de fila le o prazo: o denunciante nao o enxerga (sem oraculo de contagem)'
);
select ok(
  not has_function_privilege('authenticated', 'private.family_key(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.family_key(uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.family_key(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.provider_hidden_by_report(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.provider_hidden_by_report(uuid)', 'execute'),
  'a chave de familia e o predicado de ocultacao nao sao executaveis por nenhum papel de cliente'
);
select is((
  select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and (p.proname ilike '%family_key%' or p.proname ilike '%household%')
), 0, 'nenhuma funcao publica calcula ou devolve chave de familia, titular ou familiar');
select ok(
  has_function_privilege('authenticated', 'public.hidden_provider_ids()', 'execute')
  and not has_function_privilege('anon', 'public.hidden_provider_ids()', 'execute'),
  'hidden_provider_ids so para authenticated'
);
select ok(
  has_function_privilege('service_role', 'public.list_open_reports()', 'execute')
  and not has_function_privilege('authenticated', 'public.list_open_reports()', 'execute')
  and not has_function_privilege('anon', 'public.list_open_reports()', 'execute'),
  'a fila do operador (com prazo e familias) e so do service_role'
);
select ok(
  (select position('pg_advisory_xact_lock' in prosrc) > 0
     from pg_proc where oid = 'private.reports_provider_before_insert()'::regprocedure)
  and (select position('family_key' in prosrc) > 0
     from pg_proc where oid = 'private.reports_provider_before_insert()'::regprocedure),
  'duplicata de familia sob lock por negocio, com a chave privada'
);

-- ═══ B. Mudança ════════════════════════════════════════════════════════════
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select lives_ok(
  $$ insert into public.listings (
       id, owner_user_id, kind, status, title, description, category, condition, price_cents,
       locality_id, moving_month, cep, latitude, longitude, localizacao_publica)
     values ('a6000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002',
       'item', 'draft', 'Sofa da mudanca', 'Sofa de tres lugares', 'moveis', 'used', 90000,
       '00000000-0000-4000-8000-000000000001', current_setting('test.mes_prox'),
       '69000000', -3.105, -60.028, 'aproximada') $$,
  'o dono grava um desapego de Mudanca com o mes seguinte e escolha aproximada'
);
select lives_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Mesa', 'Mesa de jantar',
       'moveis', 'used', 50000, '00000000-0000-4000-8000-000000000001',
       current_setting('test.mes_atual')) $$,
  'o mes corrente vale (limite inferior)'
);
select lives_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Estante', 'Estante grande',
       'moveis', 'used', 40000, '00000000-0000-4000-8000-000000000001',
       current_setting('test.mes_mais24')) $$,
  'daqui a 24 meses vale (limite superior)'
);
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Passado', 'Mes passado',
       'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001',
       current_setting('test.mes_passado')) $$,
  '22023', 'invalid moving month',
  'mes passado e recusado no momento da escrita'
);
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Longe', 'Daqui a 25 meses',
       'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001',
       current_setting('test.mes_mais25')) $$,
  '22023', 'invalid moving month',
  'mais de 24 meses a frente e recusado'
);
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Mes 13', 'x',
       'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001', '13/2027') $$,
  '22023', 'invalid moving month', 'mes 13 e recusado');
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Mes 00', 'x',
       'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001', '00/2027') $$,
  '22023', 'invalid moving month', 'mes 00 e recusado');
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Mes curto', 'x',
       'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001', '5/2027') $$,
  '22023', 'invalid moving month', 'mes sem zero a esquerda e recusado');
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Iso', 'x',
       'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001', '2027-05') $$,
  '22023', 'invalid moving month', 'formato AAAA-MM e recusado');
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Com dia', 'x',
       'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001', '15/05/2027') $$,
  '22023', 'invalid moving month', 'um dia exato nao entra: so MM/AAAA');
-- Mudar o mês depois: passado recusado, futuro aceito, e outros campos seguem graváveis.
select throws_ok(
  $$ update public.listings set moving_month = current_setting('test.mes_passado')
     where id = 'a6000000-0000-4000-8000-000000000001' $$,
  '22023', 'invalid moving month',
  'trocar para um mes passado tambem e recusado'
);
select lives_ok(
  $$ update public.listings set moving_month = current_setting('test.mes_atual')
     where id = 'a6000000-0000-4000-8000-000000000001' $$,
  'trocar para o mes corrente vale'
);
-- Anúncio cujo mês passou depois: continua editável por outros campos, mas o mês não troca para passado.
select pg_temp.agir_como('super');
alter table public.listings disable trigger listings_check_moving_month;
insert into public.listings (id, owner_user_id, kind, status, title, description, category,
  condition, price_cents, locality_id, moving_month)
values ('a6000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002',
  'item', 'draft', 'Mudanca antiga', 'Ja passou', 'moveis', 'used', 100,
  '00000000-0000-4000-8000-000000000001', current_setting('test.mes_passado'));
alter table public.listings enable trigger listings_check_moving_month;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select lives_ok(
  $$ update public.listings set title = 'Mudanca antiga, preco novo', price_cents = 200
     where id = 'a6000000-0000-4000-8000-000000000002' $$,
  'o anuncio cujo mes passou depois segue editavel por outros campos'
);
select lives_ok(
  $$ update public.listings set moving_month = current_setting('test.mes_passado')
     where id = 'a6000000-0000-4000-8000-000000000002' $$,
  'reafirmar o mesmo mes (sem mudanca) nao revalida'
);
select throws_ok(
  $$ update public.listings set moving_month = to_char(
       (now() at time zone 'America/Sao_Paulo')::date - interval '2 months', 'MM/YYYY')
     where id = 'a6000000-0000-4000-8000-000000000002' $$,
  '22023', 'invalid moving month',
  'trocar para outro mes passado e recusado'
);
-- Só desapego; endereço pela escolha.
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, locality_id, moving_month)
     values ('10000000-0000-4000-8000-000000000002', 'property', 'draft', 'Casa',
       '00000000-0000-4000-8000-000000000001', current_setting('test.mes_prox')) $$,
  '23514', null,
  'imovel nao tem mes de mudanca (so desapego)'
);
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month, cep, latitude, longitude,
       localizacao_publica, address)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Aproximado com numero',
       'x', 'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001',
       current_setting('test.mes_prox'), '69000000', -3.105, -60.028, 'aproximada',
       'Rua das Flores, 123') $$,
  '23514', null,
  'endereco aproximado nao guarda o numero: o texto do endereco so existe na escolha exata'
);
select lives_ok(
  $$ insert into public.listings (id, owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month, cep, latitude, longitude,
       localizacao_publica, address)
     values ('a6000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002',
       'item', 'draft', 'Exato por escolha', 'Retirada em casa', 'moveis', 'used', 100,
       '00000000-0000-4000-8000-000000000001', current_setting('test.mes_prox'), '69000000',
       -3.1019, -60.025, 'exata', 'Rua das Flores, 123') $$,
  'na escolha exata o anunciante publica o endereco'
);
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, cep, latitude, longitude, localizacao_publica)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Exato sem Mudanca', 'x',
       'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001', '69000000', -3.1019,
       -60.025, 'exata') $$,
  '23514', null,
  'a regra do desapego comum (nunca exato) continua valendo fora da Mudanca'
);
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, description, category,
       condition, price_cents, locality_id, moving_month, localizacao_publica)
     values ('10000000-0000-4000-8000-000000000002', 'item', 'draft', 'Exato sem CEP', 'x',
       'moveis', 'used', 100, '00000000-0000-4000-8000-000000000001',
       current_setting('test.mes_prox'), 'exata') $$,
  '23514', null,
  'a escolha exata exige CEP tambem na Mudanca'
);
-- Leitura pelos outros: anúncios ativos de Mudança (aproximado e exato).
select pg_temp.agir_como('super');
insert into public.listings (id, owner_user_id, kind, status, title, description, category,
  condition, price_cents, locality_id, moving_month, cep, latitude, longitude,
  localizacao_publica, address, published_at)
values
  ('a6000000-0000-4000-8000-0000000000a1', '10000000-0000-4000-8000-000000000002',
   'item', 'active', 'Mudanca aproximada', 'Vendo tudo', 'moveis', 'used', 100,
   '00000000-0000-4000-8000-000000000001', current_setting('test.mes_prox'), '69000000',
   -3.105, -60.028, 'aproximada', null, now()),
  ('a6000000-0000-4000-8000-0000000000a2', '10000000-0000-4000-8000-000000000002',
   'item', 'active', 'Mudanca exata', 'Retirada em casa', 'moveis', 'used', 100,
   '00000000-0000-4000-8000-000000000001', current_setting('test.mes_atual'), '69000000',
   -3.1019, -60.025, 'exata', 'Rua das Flores, 123', now()),
  ('a6000000-0000-4000-8000-0000000000a3', '10000000-0000-4000-8000-000000000002',
   'item', 'active', 'Desapego comum', 'Sem mudanca', 'moveis', 'used', 100,
   '00000000-0000-4000-8000-000000000001', null, null, null, null, null, null, now());
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is(
  (select moving_month from public.listings where id = 'a6000000-0000-4000-8000-0000000000a1'),
  current_setting('test.mes_prox'),
  'quem ve o anuncio le o mes previsto'
);
select ok(
  (select moving_month ~ '^[0-9]{2}/[0-9]{4}$' and length(moving_month) = 7
     from public.listings where id = 'a6000000-0000-4000-8000-0000000000a1'),
  'o mes sai como MM/AAAA, sem dia'
);
select is(
  (select address from public.listings where id = 'a6000000-0000-4000-8000-0000000000a1'),
  null,
  'anuncio aproximado: o endereco lido por outra pessoa e nulo, sem numero'
);
select is(
  (select address from public.listings where id = 'a6000000-0000-4000-8000-0000000000a2'),
  'Rua das Flores, 123',
  'anuncio exato: o endereco publicado por escolha do anunciante e lido'
);
select is((
  select count(*)::integer from public.listings
  where moving_month = current_setting('test.mes_prox') and status = 'active'
    and id in ('a6000000-0000-4000-8000-0000000000a1', 'a6000000-0000-4000-8000-0000000000a2',
               'a6000000-0000-4000-8000-0000000000a3')
), 1, 'a colecao filtra pelo mes: so o anuncio daquele mes');
select is((
  select count(*)::integer from public.listings
  where moving_month is not null and status = 'active'
    and id in ('a6000000-0000-4000-8000-0000000000a1', 'a6000000-0000-4000-8000-0000000000a2',
               'a6000000-0000-4000-8000-0000000000a3')
), 2, 'a colecao Mudanca traz os dois anuncios de mudanca e nao o desapego comum');
-- Quem consulta de outra cidade (ADR da consulta) le o anuncio ativo, e o aproximado continua
-- sem numero para ele; quem nao e de cidade nenhuma nao le nada.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select is(
  (select address from public.listings where id = 'a6000000-0000-4000-8000-0000000000a1'),
  null,
  'consulta de outra cidade: o aproximado segue sem endereco'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000005');
select is((
  select count(*)::integer from public.listings where moving_month is not null
), 0, 'quem nao e de cidade nenhuma nao ve nenhum anuncio de Mudanca');
select pg_temp.agir_como('anon');
select throws_ok(
  $$ select moving_month from public.listings $$,
  '42501', null,
  'anonimo nao le o mes (nem a tabela)'
);

-- ═══ C. Relatos ════════════════════════════════════════════════════════════
select pg_temp.agir_como('super');
select is((
  select count(*)::integer from public.service_requests
  where requester_user_id in ('10000000-0000-4000-8000-000000000002',
                              '10000000-0000-4000-8000-000000000007')
), 0, 'ninguem do teste teve pedido anterior com o negocio');
select is((
  select count(*)::integer from public.dm_conversations
  where participant_a in ('10000000-0000-4000-8000-000000000002',
                                  '10000000-0000-4000-8000-000000000007')
     or participant_b in ('10000000-0000-4000-8000-000000000002',
                                  '10000000-0000-4000-8000-000000000007')
), 0, 'nem conversa anterior: conduta e assedio sao relataveis sem contato previo');

-- Titular relata B1 (conduta), sem conversa ou pedido anterior.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select lives_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b1')::uuid, 'conduta',
             'Conduta: tratou mal uma vizinha') $$,
  'o titular relata conduta no negocio, sem conversa ou pedido anterior'
);
select is((
  select count(*)::integer from public.reports where target_id = current_setting('test.b1')::uuid
), 1, 'quem relata ve o proprio relato');
select is((
  select category from public.reports where target_id = current_setting('test.b1')::uuid
), 'conduta', 'com a propria categoria');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select is((
  select count(*)::integer from public.reports where target_id = current_setting('test.b1')::uuid
), 0, 'o familiar vinculado nao le o relato do titular');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000007');
select is((
  select count(*)::integer from public.reports where target_id = current_setting('test.b1')::uuid
), 0, 'outra familia nao le o relato');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select is((
  select count(*)::integer from public.reports where target_id = current_setting('test.b1')::uuid
), 0, 'a dona do negocio nao le quem a relatou');

-- Familiar vinculado ao titular: o segundo relato da mesma familia e recusado, de forma uniforme.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b1')::uuid, 'assedio', 'Assedio: mensagem') $$,
  '23505', 'duplicate report',
  'titular + familiar no mesmo negocio = 1 relato: o segundo recebe conflito'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b1')::uuid, 'conduta', 'De novo') $$,
  '23505', 'duplicate report',
  'a propria duplicata recebe o mesmo conflito, com a mesma mensagem (nao diz quem relatou)'
);
select pg_temp.agir_como('super');
select is((
  select count(*)::integer from public.reports where target_id = current_setting('test.b1')::uuid
), 1, 'a familia 1 tem um unico relato aberto em B1');
select is((
  select review_due_at from public.list_open_reports()
  where target_id = current_setting('test.b1')::uuid
), null, 'com uma familia so, nao ha revisao nem prazo');
select is((
  select open_families_on_target from public.list_open_reports()
  where target_id = current_setting('test.b1')::uuid
), 1, 'a fila conta uma familia');

-- Ao contrario: o familiar relata primeiro (B3) e o titular recebe o conflito.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000008');
select lives_ok(
  $$ insert into public.reports (reporter_user_id, target_type, target_id, category, reason)
     values ('10000000-0000-4000-8000-000000000007', 'provider_profile',
             current_setting('test.b3')::uuid, 'cobranca', 'Cobranca abusiva') $$,
  'o familiar relata B3 (mesmo mandando outro reporter_user_id)'
);
select pg_temp.agir_como('super');
select is((
  select reporter_user_id from public.reports where target_id = current_setting('test.b3')::uuid
), '10000000-0000-4000-8000-000000000008'::uuid,
  'o autor do relato e sempre o chamador, nunca o que o corpo manda');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000007');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b3')::uuid, 'cobranca', 'Cobranca') $$,
  '23505', 'duplicate report',
  'o titular depois do familiar tambem recebe o conflito uniforme'
);

-- Segunda familia em B1: abre a revisao de 24 h.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000007');
select lives_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b1')::uuid, 'assedio',
             'Assedio: abordagem insistente') $$,
  'uma segunda familia relata o mesmo negocio'
);
select is((
  select count(*)::integer from public.reports where target_id = current_setting('test.b1')::uuid
), 1, 'a segunda familia tambem so le o proprio relato (nunca o da primeira)');
select is((
  select category from public.reports where target_id = current_setting('test.b1')::uuid
), 'assedio', 'e a propria categoria');
select throws_ok(
  $$ select * from private.report_review_deadlines $$,
  '42501', null,
  'quem relata nao le o prazo de revisao (nao ha como contar familias)'
);
select throws_ok(
  $$ select * from public.list_open_reports() $$,
  '42501', null,
  'quem relata nao le a fila do operador'
);
select throws_ok(
  $$ select private.family_key('10000000-0000-4000-8000-000000000002') $$,
  '42501', null,
  'a chave de familia nao e chamavel pelo cliente'
);
select pg_temp.agir_como('super');
select is((
  select count(*)::integer from public.list_open_reports()
  where target_id = current_setting('test.b1')::uuid and review_due_at is not null
), 2, 'duas familias distintas marcam os dois relatos abertos para revisao');
select ok((
  select bool_and(review_due_at > now() + interval '23 hours 59 minutes'
                  and review_due_at <= now() + interval '24 hours')
  from public.list_open_reports() where target_id = current_setting('test.b1')::uuid
), 'o prazo de revisao e de 24 h a partir do segundo relato, visivel na fila do operador');
select is((
  select max(open_families_on_target) from public.list_open_reports()
  where target_id = current_setting('test.b1')::uuid
), 2, 'a fila conta duas familias (e nunca diz quem sao)');
select is((
  select open_reports_on_target from public.list_open_reports()
  where target_id = current_setting('test.b1')::uuid limit 1
), 2, 'e dois relatos abertos no alvo');
select is((
  select array_agg(report_category order by report_category)
  from public.list_open_reports() where target_id = current_setting('test.b1')::uuid
), array['assedio', 'conduta'], 'a fila traz a categoria de cada relato');
select is((
  select target_excerpt from public.list_open_reports()
  where target_id = current_setting('test.b1')::uuid limit 1
), 'Marmitas da Ju', 'a fila mostra o negocio relatado');
select is((
  select target_type::text from public.list_open_reports() limit 1
), 'provider_profile', 'os relatos em revisao vem primeiro na fila');
select is((
  select count(*)::integer from public.list_open_reports()
  where target_id = current_setting('test.b3')::uuid and review_due_at is not null
), 0, 'B3 tem uma familia so: sem revisao');

-- Terceira familia herda o prazo ja aberto (nao reinicia o relogio).
select pg_temp.agir_como('10000000-0000-4000-8000-000000000012');
select lives_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b1')::uuid, 'conduta', 'Conduta: grosseria') $$,
  'uma terceira familia relata o mesmo negocio'
);
select pg_temp.agir_como('super');
select is((
  select count(distinct review_due_at)::integer from public.list_open_reports()
  where target_id = current_setting('test.b1')::uuid and review_due_at is not null
), 1, 'a terceira entra com o mesmo prazo das anteriores');
select is((
  select count(*)::integer from public.list_open_reports()
  where target_id = current_setting('test.b1')::uuid and review_due_at is not null
), 3, 'os tres relatos abertos estao em revisao');

-- Outras categorias nao ocultam: B1 tem conduta e assedio abertos e segue na listagem e na busca.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000007');
select is((
  select count(*)::integer from public.hidden_provider_ids()
), 0, 'conduta, assedio e cobranca nao ocultam nenhum negocio');
select ok(
  current_setting('test.b1')::uuid in (select id from public.search_providers(null, null, null)),
  'o negocio com relatos de conduta e assedio segue na busca'
);

-- Segurança: oculta B2 da listagem e da busca; a ficha por link segue legivel.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select lives_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b2')::uuid, 'seguranca',
             'Seguranca: instalacao eletrica perigosa') $$,
  'relato de seguranca no negocio'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000007');
select ok(
  current_setting('test.b2')::uuid in (select * from public.hidden_provider_ids()),
  'seguranca oculta o negocio da listagem (ids ocultos)'
);
select ok(
  current_setting('test.b2')::uuid not in (select id from public.search_providers(null, null, null)),
  'seguranca oculta o negocio da busca'
);
select ok(
  current_setting('test.b1')::uuid in (select id from public.search_providers(null, null, null)),
  'e so ele: os outros negocios seguem na busca'
);
select is((
  select count(*)::integer from public.provider_profiles where id = current_setting('test.b2')::uuid
), 1, 'a ficha por link segue legivel: a segunda familia consegue relatar');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000009');
select ok(
  current_setting('test.b2')::uuid not in (select id from public.search_providers(null, null, null)),
  'nem a dona o ve na busca enquanto o relato esta aberto'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select is((select count(*)::integer from public.hidden_provider_ids()), 0,
  'quem nao ve o negocio nao aprende que ele esta oculto (sem oraculo)');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000007');
select lives_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b2')::uuid, 'seguranca', 'Seguranca: fios soltos') $$,
  'a segunda familia relata a seguranca de B2'
);
-- Decisão do operador: dispensar um relato mantém o outro aberto, e o negócio segue oculto.
select pg_temp.agir_como('super');
select lives_ok(
  $$ select public.resolve_report(
       (select r.id from public.reports r where r.target_id = current_setting('test.b2')::uuid
          and r.reporter_user_id = '10000000-0000-4000-8000-000000000002'),
       '10000000-0000-4000-8000-0000000000d1', 'dismiss', 'sem violacao') $$,
  'o operador dispensa o primeiro relato de seguranca'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000012');
select ok(
  current_setting('test.b2')::uuid in (select * from public.hidden_provider_ids()),
  'com outro relato de seguranca aberto o negocio continua oculto'
);
select pg_temp.agir_como('super');
select lives_ok(
  $$ select public.resolve_report(
       (select r.id from public.reports r where r.target_id = current_setting('test.b2')::uuid
          and r.status = 'open'),
       '10000000-0000-4000-8000-0000000000d1', 'dismiss', 'sem violacao') $$,
  'o operador dispensa o segundo'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000012');
select ok(
  current_setting('test.b2')::uuid in (select id from public.search_providers(null, null, null)),
  'decidido o ultimo relato de seguranca, o negocio volta a busca'
);
select is((select count(*)::integer from public.hidden_provider_ids()), 0,
  'e sai da lista de ocultos');

-- Categoria e visibilidade: validadas no banco, na ordem que nao vira oraculo.
select pg_temp.agir_como('10000000-0000-4000-8000-000000000012');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b3')::uuid, 'inventada', 'x') $$,
  '22023', 'invalid report category', 'categoria fora da lista e recusada'
);
select throws_ok(
  $$ insert into public.reports (target_type, target_id, reason)
     values ('provider_profile', current_setting('test.b3')::uuid, 'sem categoria') $$,
  '22023', 'invalid report category', 'relato de negocio sem categoria e recusado'
);
select pg_temp.agir_como('super');
select throws_ok(
  $$ insert into public.reports (reporter_user_id, target_type, target_id, category, reason)
     values ('10000000-0000-4000-8000-000000000002', 'post',
             '60000000-0000-4000-8000-0000000000ff', 'conduta', 'x') $$,
  '23514', null, 'categoria so existe em relato de negocio'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000003');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b1')::uuid, 'conduta', 'x') $$,
  'P0002', 'business not found', 'membro de outra cidade: negocio nao encontrado'
);
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', '30000000-0000-4000-8000-0000000000ee', 'conduta', 'x') $$,
  'P0002', 'business not found', 'negocio inexistente da exatamente a mesma resposta'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000005');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b1')::uuid, 'conduta', 'x') $$,
  'P0002', 'business not found', 'quem nao e de cidade nenhuma tambem nao acha o negocio'
);
select pg_temp.agir_como('anon');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b1')::uuid, 'conduta', 'x') $$,
  '42501', null, 'anonimo nao relata'
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b1')::uuid, 'conduta', 'x') $$,
  'P0001', 'cannot report your own content', 'a dona nao relata o proprio negocio'
);

-- Teto diário (5 por pessoa) e veto de conta antes dos limites.
select pg_temp.agir_como('super');
insert into public.reports (reporter_user_id, target_type, target_id, category, reason)
select '10000000-0000-4000-8000-000000000010', 'provider_profile',
       ('30000000-0000-4000-8000-0000000000' || lpad(g::text, 2, '0'))::uuid, 'outro', 'teto'
from generate_series(1, 5) g;
select pg_temp.agir_como('10000000-0000-4000-8000-000000000010');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b3')::uuid, 'conduta', 'sexto') $$,
  '54000', 'too many reports today', 'o sexto relato do dia e recusado'
);
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', '30000000-0000-4000-8000-0000000000ee', 'conduta', 'x') $$,
  'P0002', 'business not found',
  'o limite nao vira oraculo: negocio inexistente responde "nao encontrado", nunca "limite"'
);
select pg_temp.agir_como('super');
insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000010');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000010');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b3')::uuid, 'conduta', 'x') $$,
  '42501', 'account cannot write content',
  'conta suspensa no limite recebe o veto de conta, nao o limite'
);
select pg_temp.agir_como('super');
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000010';
insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000010', now() + interval '30 days');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000010');
select throws_ok(
  $$ insert into public.reports (target_type, target_id, category, reason)
     values ('provider_profile', current_setting('test.b3')::uuid, 'conduta', 'x') $$,
  '42501', 'account cannot write content',
  'conta com exclusao pedida no limite recebe o veto de conta, nao o limite'
);
select pg_temp.agir_como('super');
delete from public.account_deletion_requests where user_id = '10000000-0000-4000-8000-000000000010';

-- Conta apagada: o relato fica sem autor e conta como uma familia a parte.
insert into public.reports (reporter_user_id, target_type, target_id, category, reason)
values (null, 'provider_profile', current_setting('test.b3')::uuid, 'outro', 'autor ja apagado');
select is((
  select count(*)::integer from public.list_open_reports()
  where target_id = current_setting('test.b3')::uuid and review_due_at is not null
), 2, 'relato de conta apagada conta como outra familia e abre a revisao');

-- A fila conta FAMILIAS, nao relatos: o titular entra por via privilegiada (a regra de membro nao
-- vale ali) e o negocio segue com 3 relatos abertos e 2 familias.
insert into public.reports (reporter_user_id, target_type, target_id, category, reason)
values ('10000000-0000-4000-8000-000000000007', 'provider_profile',
        current_setting('test.b3')::uuid, 'outro', 'titular por via privilegiada');
select is((
  select open_reports_on_target from public.list_open_reports()
  where target_id = current_setting('test.b3')::uuid limit 1
), 3, 'tres relatos abertos em B3');
select is((
  select max(open_families_on_target) from public.list_open_reports()
  where target_id = current_setting('test.b3')::uuid
), 2, 'mas so duas familias: titular e familiar contam como uma, a conta apagada como outra');

-- Decisão sobre negócio sem dono (partida a frio): decidível, sem 'target missing'.
alter table public.provider_profiles alter column owner_user_id drop not null;
insert into public.provider_profiles (id, owner_user_id, display_name, category)
values ('30000000-0000-4000-8000-0000000000c1', null, 'Negocio sem dono', 'alimentacao');
insert into public.reports (id, reporter_user_id, target_type, target_id, category, reason)
values ('a7000000-0000-4000-8000-0000000000c1', '10000000-0000-4000-8000-000000000002',
        'provider_profile', '30000000-0000-4000-8000-0000000000c1', 'seguranca', 'Seguranca: perigo');
select lives_ok(
  $$ select public.resolve_report('a7000000-0000-4000-8000-0000000000c1',
       '10000000-0000-4000-8000-0000000000d1', 'hide', 'ocultar') $$,
  'o operador oculta um negocio sem dono (nao e target missing)'
);
select is((
  select is_deleted from public.provider_profiles where id = '30000000-0000-4000-8000-0000000000c1'
), true, 'e o negocio sem dono fica oculto');
select throws_ok(
  $$ select public.resolve_report('a7000000-0000-4000-8000-0000000000c1',
       '10000000-0000-4000-8000-0000000000d1', 'hide', 'de novo') $$,
  'P0002', 'already resolved', 'decidir de novo e recusado');

-- Decisão 'hide' em B1: o negócio some para todos (is_deleted), a evidência fica.
select lives_ok(
  $$ select public.resolve_report(
       (select r.id from public.reports r where r.target_id = current_setting('test.b1')::uuid
          and r.reporter_user_id = '10000000-0000-4000-8000-000000000007'),
       '10000000-0000-4000-8000-0000000000d1', 'hide', 'confirmado') $$,
  'o operador oculta o negocio relatado por duas familias'
);
select is((
  select is_deleted from public.provider_profiles where id = current_setting('test.b1')::uuid
), true, 'ocultar marca o negocio (a linha e os relatos ficam como evidencia)');
select is((
  select count(*)::integer from public.reports where target_id = current_setting('test.b1')::uuid
), 3, 'os tres relatos continuam como evidencia');
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select is((
  select count(*)::integer from public.provider_profiles where id = current_setting('test.b1')::uuid
), 0, 'depois da decisao de ocultar, ninguem mais le a ficha');

select * from finish();
rollback;
