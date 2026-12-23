-- Guarda de escrita direta em service_request_photos (solicitante, prestador,
-- terceiros, anon, conta suspensa e escrita interna sem auth.uid()).
--
-- Dados sintéticos. Roda como authenticated de verdade nos casos de sessão.

begin;

create extension if not exists pgtap with schema extensions;
select plan(27);

\ir fixtures/foundation.inc
\ir fixtures/communities.inc

-- ── Fixtures sintéticas ──────────────────────────────────────────────────────
-- 021: solicitante nível 1
-- 022: solicitante nível 2
-- 023: solicitante nível 1 que também é prestador ativo
-- 024: prestador do pedido (prestador civil, não é conta de prestador)
-- 025: terceiro nível 1
-- 026: terceiro nível 2
-- 027: solicitante nível 2 suspenso

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000021', 'photo-requester-one@example.invalid'),
  ('10000000-0000-4000-8000-000000000022', 'photo-requester-two@example.invalid'),
  ('10000000-0000-4000-8000-000000000023', 'photo-requester-provider@example.invalid'),
  ('10000000-0000-4000-8000-000000000024', 'photo-provider@example.invalid'),
  ('10000000-0000-4000-8000-000000000025', 'photo-third-one@example.invalid'),
  ('10000000-0000-4000-8000-000000000026', 'photo-third-two@example.invalid'),
  ('10000000-0000-4000-8000-000000000027', 'photo-suspended-two@example.invalid');

insert into public.locality_memberships (user_id, locality_id)
values
  ('10000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000024', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000025', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000026', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000027', '00000000-0000-4000-8000-000000000001');

insert into private.verification_outcomes (user_id, status, eligibility_class, checked_at)
values
  ('10000000-0000-4000-8000-000000000021', 'verified', 'active_federal_military', '2026-12-01 12:00:00+00'),
  ('10000000-0000-4000-8000-000000000022', 'verified', 'active_federal_military', '2026-12-01 12:00:00+00'),
  ('10000000-0000-4000-8000-000000000023', 'verified', 'active_federal_military', '2026-12-01 12:00:00+00'),
  ('10000000-0000-4000-8000-000000000025', 'verified', 'active_federal_military', '2026-12-01 12:00:00+00'),
  ('10000000-0000-4000-8000-000000000026', 'verified', 'active_federal_military', '2026-12-01 12:00:00+00'),
  ('10000000-0000-4000-8000-000000000027', 'verified', 'active_federal_military', '2026-12-01 12:00:00+00');

insert into private.member_confirmations (user_id, method)
values
  ('10000000-0000-4000-8000-000000000022', 'document'),
  ('10000000-0000-4000-8000-000000000026', 'document'),
  ('10000000-0000-4000-8000-000000000027', 'document');

insert into public.provider_accounts (auth_user_id, invited_by, community_id, locality_id)
values (
  '10000000-0000-4000-8000-000000000023',
  '10000000-0000-4000-8000-000000000001',
  '70000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001'
);

insert into public.provider_profiles (id, owner_user_id, display_name, category)
values (
  '30000000-0000-4000-8000-000000000024',
  '10000000-0000-4000-8000-000000000024',
  'Prestador Foto',
  'assistencia_tecnica'
);

insert into public.service_requests (
  id, requester_user_id, provider_id, provider_user_id, category, description
) values
  (
    'd1000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000021',
    '30000000-0000-4000-8000-000000000024',
    '10000000-0000-4000-8000-000000000024',
    'assistencia_tecnica',
    'Pedido sintético nível 1'
  ),
  (
    'd1000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000022',
    '30000000-0000-4000-8000-000000000024',
    '10000000-0000-4000-8000-000000000024',
    'assistencia_tecnica',
    'Pedido sintético nível 2'
  ),
  (
    'd1000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000023',
    '30000000-0000-4000-8000-000000000024',
    '10000000-0000-4000-8000-000000000024',
    'assistencia_tecnica',
    'Pedido sintético prestador nível 1'
  ),
  (
    'd1000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000027',
    '30000000-0000-4000-8000-000000000024',
    '10000000-0000-4000-8000-000000000024',
    'assistencia_tecnica',
    'Pedido sintético suspenso'
  );

insert into public.service_request_photos (request_id, photo_path, position) values
  (
    'd1000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000001/0-existing.jpg',
    0
  ),
  (
    'd1000000-0000-4000-8000-000000000004',
    'd1000000-0000-4000-8000-000000000004/0-existing.jpg',
    0
  );

insert into storage.objects (bucket_id, name, owner) values (
  'service-request-photos',
  'd1000000-0000-4000-8000-000000000002/0-troca.png',
  '10000000-0000-4000-8000-000000000022'
);

insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000027');

-- ── Solicitante nível 1 ──────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000021', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    insert into public.service_request_photos (request_id, photo_path, position)
    values (
      'd1000000-0000-4000-8000-000000000001',
      'd1000000-0000-4000-8000-000000000001/0-direto.jpg',
      1
    )
  $$,
  '42501',
  'level_two_required',
  'solicitante nível 1: INSERT direto recusado'
);

select throws_ok(
  $$
    select public.register_service_request_photo(
      'd1000000-0000-4000-8000-000000000001',
      'd1000000-0000-4000-8000-000000000001/0-troca.jpg',
      0
    )
  $$,
  '42501',
  'level_two_required',
  'solicitante nível 1: troca pelo RPC em posição existente recusada'
);

select is(
  (
    select photo_path
      from public.service_request_photos
     where request_id = 'd1000000-0000-4000-8000-000000000001'
       and position = 0
  ),
  'd1000000-0000-4000-8000-000000000001/0-existing.jpg',
  'solicitante nível 1: a linha existente não muda'
);

-- ── Solicitante nível 2 ──────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000022', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    insert into public.service_request_photos (request_id, photo_path, position)
    values (
      'd1000000-0000-4000-8000-000000000002',
      'd1000000-0000-4000-8000-000000000002/0-direta.jpg',
      0
    )
  $$,
  'solicitante nível 2: insere foto'
);

select is(
  public.register_service_request_photo(
    'd1000000-0000-4000-8000-000000000002',
    'd1000000-0000-4000-8000-000000000002/0-troca.png',
    0
  ),
  'd1000000-0000-4000-8000-000000000002/0-direta.jpg',
  'solicitante nível 2: troca pelo RPC devolve o caminho anterior'
);

select is(
  (
    select photo_path
      from public.service_request_photos
     where request_id = 'd1000000-0000-4000-8000-000000000002'
       and position = 0
  ),
  'd1000000-0000-4000-8000-000000000002/0-troca.png',
  'solicitante nível 2: troca pelo RPC atualiza a linha'
);

select throws_ok(
  $$
    insert into public.service_request_photos (request_id, photo_path, position)
    values (
      'd1000000-0000-4000-8000-000000000002',
      'd1000000-0000-4000-8000-000000000001/0-alheio.jpg',
      1
    )
  $$,
  '23514',
  null,
  'solicitante nível 2: INSERT direto com caminho de outro pedido recusado'
);

-- ── Solicitante nível 1 que é prestador ativo ────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000023', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    insert into public.service_request_photos (request_id, photo_path, position)
    values (
      'd1000000-0000-4000-8000-000000000003',
      'd1000000-0000-4000-8000-000000000003/0-prestador.jpg',
      0
    )
  $$,
  'solicitante nível 1 prestador ativo: insere no próprio pedido'
);

-- ── Prestador do pedido ──────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000024', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select isnt_empty(
  $$
    select 1
      from public.service_request_photos
     where request_id = 'd1000000-0000-4000-8000-000000000002'
  $$,
  'prestador do pedido: lê a linha'
);

select isnt_empty(
  $$
    select 1
      from storage.objects
     where bucket_id = 'service-request-photos'
       and name = 'd1000000-0000-4000-8000-000000000002/0-troca.png'
  $$,
  'prestador do pedido: lê o objeto no storage'
);

select throws_ok(
  $$
    insert into public.service_request_photos (request_id, photo_path, position)
    values (
      'd1000000-0000-4000-8000-000000000002',
      'd1000000-0000-4000-8000-000000000002/0-prestador.jpg',
      1
    )
  $$,
  '42501',
  null,
  'prestador do pedido: não insere linha'
);

-- ── Terceiro nível 1 ─────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000025', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is_empty(
  $$
    select 1
      from public.service_request_photos
     where request_id = 'd1000000-0000-4000-8000-000000000002'
  $$,
  'terceiro nível 1: não lê a linha'
);

select is_empty(
  $$
    select 1
      from storage.objects
     where bucket_id = 'service-request-photos'
       and name = 'd1000000-0000-4000-8000-000000000002/0-troca.png'
  $$,
  'terceiro nível 1: não lê o objeto'
);

select throws_ok(
  $$
    insert into public.service_request_photos (request_id, photo_path, position)
    values (
      'd1000000-0000-4000-8000-000000000002',
      'd1000000-0000-4000-8000-000000000002/0-terceiro1.jpg',
      2
    )
  $$,
  '42501',
  null,
  'terceiro nível 1: não insere linha'
);

select throws_ok(
  $$
    insert into storage.objects (bucket_id, name, owner)
    values (
      'service-request-photos',
      'd1000000-0000-4000-8000-000000000002/0-terceiro1.jpg',
      '10000000-0000-4000-8000-000000000025'
    )
  $$,
  '42501',
  null,
  'terceiro nível 1: não insere objeto'
);

-- ── Terceiro nível 2 ─────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000026', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is_empty(
  $$
    select 1
      from public.service_request_photos
     where request_id = 'd1000000-0000-4000-8000-000000000002'
  $$,
  'terceiro nível 2: não lê a linha'
);

select is_empty(
  $$
    select 1
      from storage.objects
     where bucket_id = 'service-request-photos'
       and name = 'd1000000-0000-4000-8000-000000000002/0-troca.png'
  $$,
  'terceiro nível 2: não lê o objeto'
);

select throws_ok(
  $$
    insert into public.service_request_photos (request_id, photo_path, position)
    values (
      'd1000000-0000-4000-8000-000000000002',
      'd1000000-0000-4000-8000-000000000002/0-terceiro2.jpg',
      3
    )
  $$,
  '42501',
  null,
  'terceiro nível 2: não insere linha'
);

select throws_ok(
  $$
    insert into storage.objects (bucket_id, name, owner)
    values (
      'service-request-photos',
      'd1000000-0000-4000-8000-000000000002/0-terceiro2.jpg',
      '10000000-0000-4000-8000-000000000026'
    )
  $$,
  '42501',
  null,
  'terceiro nível 2: não insere objeto'
);

-- ── Anon ─────────────────────────────────────────────────────────────────────
reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', '', true);
set local role anon;

select throws_ok(
  $$
    select 1
      from public.service_request_photos
     where request_id = 'd1000000-0000-4000-8000-000000000002'
  $$,
  '42501',
  null,
  'anon: não lê a linha'
);

select is_empty(
  $$
    select 1
      from storage.objects
     where bucket_id = 'service-request-photos'
       and name = 'd1000000-0000-4000-8000-000000000002/0-troca.png'
  $$,
  'anon: não lê o objeto'
);

-- ── Solicitante: DELETE e INSERT direto no storage ───────────────────────────
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000022', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    delete from public.service_request_photos
     where request_id = 'd1000000-0000-4000-8000-000000000002'
       and position = 0
  $$,
  '42501',
  null,
  'solicitante: DELETE na linha recusado'
);

select throws_ok(
  $$
    insert into storage.objects (bucket_id, name, owner)
    values (
      'service-request-photos',
      'd1000000-0000-4000-8000-000000000002/0-direto-objeto.jpg',
      '10000000-0000-4000-8000-000000000022'
    )
  $$,
  '42501',
  null,
  'solicitante: INSERT direto em storage.objects recusado'
);

-- ── Conta suspensa do solicitante nível 2 ────────────────────────────────────
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000027', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    insert into public.service_request_photos (request_id, photo_path, position)
    values (
      'd1000000-0000-4000-8000-000000000004',
      'd1000000-0000-4000-8000-000000000004/1-direto.jpg',
      1
    )
  $$,
  '42501',
  'account cannot write content',
  'conta suspensa nível 2: INSERT direto recusado'
);

select throws_ok(
  $$
    select public.register_service_request_photo(
      'd1000000-0000-4000-8000-000000000004',
      'd1000000-0000-4000-8000-000000000004/0-troca.jpg',
      0
    )
  $$,
  '42501',
  'account cannot write content',
  'conta suspensa nível 2: troca pelo RPC recusada'
);

-- ── Sem auth.uid() (postgres) ────────────────────────────────────────────────
reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', '', true);

select lives_ok(
  $$
    insert into public.service_request_photos (request_id, photo_path, position)
    values (
      'd1000000-0000-4000-8000-000000000001',
      'd1000000-0000-4000-8000-000000000001/1-postgres.jpg',
      1
    )
  $$,
  'sem auth.uid() (postgres): a inserção passa'
);

select lives_ok(
  $$
    update public.service_request_photos
       set photo_path = 'd1000000-0000-4000-8000-000000000001/1-postgres-atualizada.jpg'
     where request_id = 'd1000000-0000-4000-8000-000000000001'
       and position = 1
  $$,
  'sem auth.uid() (postgres): a atualização passa'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', '', true);
select * from finish();
rollback;
