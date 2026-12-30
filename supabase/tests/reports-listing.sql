-- Denúncia de anúncio (`listing`) e moderação pela fila do operador.
--
-- Positivo: membro denuncia anúncio ativo que lê (própria cidade, outra cidade
-- pela consulta, membro read_only), dono da cidade e membro aprovado de
-- comunidade; operador vê título/dono na fila, oculta e dispensa.
-- Negativo: dono contra o próprio anúncio, anúncio fechado, anúncio de
-- comunidade sem vínculo, inexistente, suspenso, anônimo, duplicata e membro
-- escrevendo a marca de moderação. Não visível e inexistente têm a mesma
-- negativa de RLS, sem dado da linha.
--
-- Passos de serviço limpam request.jwt.claim.sub ao sair do papel de membro.

begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

\ir fixtures/foundation.inc
\ir fixtures/communities.inc

insert into auth.users (id, email)
values ('10000000-0000-4000-8000-0000000000d1', 'operator-listing@example.invalid');
insert into public.operators (auth_user_id)
values ('10000000-0000-4000-8000-0000000000d1');

-- Catálogo de anúncios do teste (criado como superusuário, sem sessão).
insert into public.listings (id, owner_user_id, kind, status, title, locality_id)
values
  ('e1000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001', 'property', 'active',
   'Apartamento no Centro', '00000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000002',
   '10000000-0000-4000-8000-000000000001', 'property', 'closed',
   'Apartamento encerrado', '00000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000004',
   '10000000-0000-4000-8000-000000000002', 'property', 'active',
   'Bicicleta do Member Two', '00000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000005',
   '10000000-0000-4000-8000-000000000001', 'property', 'active',
   'Geladeira na Vila', '00000000-0000-4000-8000-000000000001');

insert into public.listings (id, owner_user_id, kind, status, title, community_id)
values
  ('e1000000-0000-4000-8000-000000000003',
   '10000000-0000-4000-8000-000000000001', 'property', 'active',
   'Casa na Vila', '70000000-0000-4000-8000-000000000001');

-- ── member-two (002): anúncio da própria cidade ──────────────────────────────

reset role;
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

select lives_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000002', 'listing',
      'e1000000-0000-4000-8000-000000000001', 'Spam: anúncio repetido'
    )
  $$,
  'membro denuncia anúncio ativo que pode ler'
);

select throws_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000002', 'listing',
      'e1000000-0000-4000-8000-000000000001', 'Spam: de novo'
    )
  $$,
  '23505', null,
  'duplicata aberta no mesmo anúncio é recusada'
);

select throws_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000002', 'listing',
      'e1000000-0000-4000-8000-000000000004', 'Spam: meu próprio anúncio'
    )
  $$,
  'P0001', 'cannot report your own content',
  'dono não denuncia o próprio anúncio'
);

select throws_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000002', 'listing',
      'e1000000-0000-4000-8000-000000000002', 'Spam: anúncio fechado'
    )
  $$,
  '42501', 'new row violates row-level security policy for table "reports"',
  'anúncio fechado não é denunciável'
);

select throws_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000002', 'listing',
      'e1000000-0000-4000-8000-0000000000ff', 'Spam: anúncio inexistente'
    )
  $$,
  '42501', 'new row violates row-level security policy for table "reports"',
  'anúncio inexistente recebe a mesma negativa do anúncio fechado'
);

select throws_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000002', 'listing',
      'e1000000-0000-4000-8000-000000000003', 'Spam: anúncio de comunidade alheia'
    )
  $$,
  '42501', 'new row violates row-level security policy for table "reports"',
  'anúncio de comunidade com vínculo pendente não é denunciável'
);

-- ── other-locality (003): consulta outra cidade ──────────────────────────────

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);

select lives_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000003', 'listing',
      'e1000000-0000-4000-8000-000000000005', 'Spam: anúncio de outra cidade'
    )
  $$,
  'membro de outra cidade denuncia anúncio ativo que a consulta permite ler'
);

select throws_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000003', 'listing',
      'e1000000-0000-4000-8000-000000000003', 'Spam: comunidade que não alcança'
    )
  $$,
  '42501', 'new row violates row-level security policy for table "reports"',
  'outra cidade não denuncia anúncio de comunidade que não lê'
);

-- ── hidden-member (004): membresia read_only ainda lê e denuncia ─────────────

reset role;
update public.locality_memberships set access = 'read_only'
where user_id = '10000000-0000-4000-8000-000000000004';

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);

select lives_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000004', 'listing',
      'e1000000-0000-4000-8000-000000000005', 'Spam: membro só leitura'
    )
  $$,
  'membro só leitura ainda denuncia anúncio ativo que continua lendo'
);

select lives_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000004', 'listing',
      'e1000000-0000-4000-8000-000000000003', 'Spam: comunidade aprovada'
    )
  $$,
  'membro aprovado da comunidade denuncia o anúncio dela'
);

-- ── suspenso (002): não denuncia ─────────────────────────────────────────────

reset role;
update public.locality_memberships set access = 'active'
where user_id = '10000000-0000-4000-8000-000000000004';
insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

select throws_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000002', 'listing',
      'e1000000-0000-4000-8000-000000000005', 'Spam: conta suspensa'
    )
  $$,
  '42501', 'new row violates row-level security policy for table "reports"',
  'conta suspensa não denuncia anúncio'
);

-- ── anônimo: não denuncia ────────────────────────────────────────────────────

reset role;
delete from public.profile_suspensions
where user_id = '10000000-0000-4000-8000-000000000002';
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'anon', true);

select throws_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000002', 'listing',
      'e1000000-0000-4000-8000-000000000001', 'Spam: anônimo'
    )
  $$,
  '42501', null,
  'anônimo não denuncia anúncio'
);

-- ── Operador: vê na fila, oculta e dispensa ──────────────────────────────────

reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', '', true);

select set_config(
  'test.report_city',
  (select id::text from public.reports
    where reporter_user_id = '10000000-0000-4000-8000-000000000002'
      and target_type = 'listing'
      and target_id = 'e1000000-0000-4000-8000-000000000001'
      and status = 'open'),
  true
);
select set_config(
  'test.report_outra',
  (select id::text from public.reports
    where reporter_user_id = '10000000-0000-4000-8000-000000000003'
      and target_type = 'listing'
      and target_id = 'e1000000-0000-4000-8000-000000000005'
      and status = 'open'),
  true
);

-- Membro não executa a fila nem resolve denúncia.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

select throws_ok(
  'select * from public.list_open_reports()',
  '42501', 'permission denied for function list_open_reports',
  'membro não executa a fila do operador'
);
select throws_ok(
  $$ select public.resolve_report(
       current_setting('test.report_city')::uuid,
       '10000000-0000-4000-8000-000000000002', 'hide', null) $$,
  '42501', 'permission denied for function resolve_report',
  'membro não resolve denúncia'
);

-- service_role: list_open_reports com título e dono do anúncio.
reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);
set local role service_role;

select is(
  (select target_excerpt from public.list_open_reports()
    where id = current_setting('test.report_city')::uuid),
  'Apartamento no Centro',
  'operador vê o título do anúncio na fila'
);
select is(
  (select target_author_name from public.list_open_reports()
    where id = current_setting('test.report_city')::uuid),
  'Member One',
  'operador vê o dono do anúncio, não o denunciante'
);
select is(
  (select open_reports_on_target from public.list_open_reports()
    where id = current_setting('test.report_city')::uuid),
  1,
  'contador de denúncias abertas no anúncio'
);
select is(
  (select open_reports_on_target from public.list_open_reports()
    where id = current_setting('test.report_outra')::uuid),
  2,
  'contador soma as duas denúncias abertas no mesmo anúncio'
);

select lives_ok(
  $$ select public.resolve_report(
       current_setting('test.report_city')::uuid,
       '10000000-0000-4000-8000-0000000000d1', 'hide', null) $$,
  'operador oculta o anúncio denunciado'
);
select lives_ok(
  $$ select public.resolve_report(
       current_setting('test.report_outra')::uuid,
       '10000000-0000-4000-8000-0000000000d1', 'dismiss', '') $$,
  'operador dispensa a denúncia sem ocultar o anúncio'
);
select throws_ok(
  $$ select public.resolve_report(
       current_setting('test.report_city')::uuid,
       '10000000-0000-4000-8000-0000000000d1', 'dismiss', null) $$,
  'P0002', 'already resolved',
  'denúncia já resolvida não é decidida de novo'
);

reset role;
select is(
  (select status from public.reports where id = current_setting('test.report_city')::uuid),
  'resolved',
  'denúncia do anúncio fica resolvida'
);
select is(
  (select resolved_by from public.reports where id = current_setting('test.report_city')::uuid),
  '10000000-0000-4000-8000-0000000000d1',
  'operador registrado na denúncia'
);
select is(
  (select moderation_hidden from public.listings
    where id = 'e1000000-0000-4000-8000-000000000001'),
  true,
  'anúncio ocultado pela marca de moderação'
);
select is(
  (select status from public.listings
    where id = 'e1000000-0000-4000-8000-000000000001'),
  'active',
  'ocultar não falsifica o status do anunciante'
);
select is(
  (select moderation_hidden_by from public.listings
    where id = 'e1000000-0000-4000-8000-000000000001'),
  '10000000-0000-4000-8000-0000000000d1',
  'ator da ocultação registrado'
);
select ok(
  (select moderation_hidden_at is not null from public.listings
    where id = 'e1000000-0000-4000-8000-000000000001'),
  'data da ocultação registrada'
);
select is(
  (select count(*)::int from public.operator_actions
    where action = 'report_hide'
      and target_id = current_setting('test.report_city')::uuid),
  1,
  'decisão auditada em operator_actions'
);
select is(
  (select count(*)::int from public.notifications
    where type = 'report_resolved'
      and target_id = current_setting('test.report_city')::uuid
      and recipient_user_id = '10000000-0000-4000-8000-000000000002'),
  1,
  'denunciante avisado da resolução'
);
select is(
  (select count(*)::int from public.notifications
    where type = 'moderation_decision'
      and recipient_user_id = '10000000-0000-4000-8000-000000000001'
      and target_id = '10000000-0000-4000-8000-000000000001'
      and action = 'hide'
      and actor_user_id is null),
  1,
  'dono avisado sem identidade do denunciante nem do operador'
);
select is(
  (select count(*)::int from public.list_open_reports()
    where id = current_setting('test.report_city')::uuid),
  0,
  'denúncia resolvida sai da fila'
);
select is(
  (select moderation_hidden from public.listings
    where id = 'e1000000-0000-4000-8000-000000000005'),
  false,
  'dispensar mantém o anúncio sem marca de moderação'
);
select is(
  (select count(*)::int from public.list_open_reports()
    where id = current_setting('test.report_outra')::uuid),
  0,
  'denúncia dispensada sai da fila'
);

-- ── Depois de ocultado: some de terceiros, dono ainda lê, membro não marca ──

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

select is(
  (select count(*)::int from public.listings
    where id = 'e1000000-0000-4000-8000-000000000001'),
  0,
  'anúncio ocultado some para terceiros'
);
select throws_ok(
  $$
    insert into public.reports (reporter_user_id, target_type, target_id, reason)
    values (
      '10000000-0000-4000-8000-000000000002', 'listing',
      'e1000000-0000-4000-8000-000000000001', 'Spam: anúncio ocultado'
    )
  $$,
  '42501', 'new row violates row-level security policy for table "reports"',
  'anúncio ocultado recebe a mesma negativa do inexistente'
);
select throws_ok(
  $$
    update public.listings
       set moderation_hidden = true
     where id = 'e1000000-0000-4000-8000-000000000004'
  $$,
  '42501', 'listing moderation flag is operator-only',
  'membro não escreve a marca de moderação direto'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.listings
    where id = 'e1000000-0000-4000-8000-000000000001'),
  1,
  'dono continua lendo o próprio anúncio ocultado'
);

select throws_ok(
  $$ update public.listings set moderation_hidden = false
      where id = 'e1000000-0000-4000-8000-000000000001' $$,
  '42501', 'listing moderation flag is operator-only',
  'dono não reexibe o anúncio ocultado'
);
select throws_ok(
  $$ delete from public.listings
      where id = 'e1000000-0000-4000-8000-000000000001' $$,
  '42501', 'listing under moderation',
  'dono não apaga o anúncio ocultado para recriar sem a marca'
);
select throws_ok(
  $$ insert into public.reports (reporter_user_id, target_type, target_id, reason)
     values ('10000000-0000-4000-8000-000000000002', 'listing',
             'e1000000-0000-4000-8000-000000000004', 'Spam: em nome de outra pessoa') $$,
  '42501', 'new row violates row-level security policy for table "reports"',
  'denunciar em nome do dono não confirma quem é o dono'
);
select lives_ok(
  $$ select public.transition_listing('e1000000-0000-4000-8000-000000000001', 'pause') $$,
  'dono pausa o anúncio ocultado'
);
select lives_ok(
  $$ select public.transition_listing('e1000000-0000-4000-8000-000000000001', 'reactivate') $$,
  'dono reativa o anúncio ocultado'
);

reset role;
select results_eq(
  $$ select status::text, moderation_hidden from public.listings
      where id = 'e1000000-0000-4000-8000-000000000001' $$,
  $$ values ('active'::text, true) $$,
  'pausar e reativar não tira a marca'
);
insert into public.listing_photos (listing_id, path, position)
values ('e1000000-0000-4000-8000-000000000001',
        'e1000000-0000-4000-8000-000000000001/foto.webp', 0);
select is(
  private.can_user_read_listing('10000000-0000-4000-8000-000000000002',
                                'e1000000-0000-4000-8000-000000000001'),
  false,
  'alerta não alcança o anúncio ocultado'
);
select is(
  private.can_user_read_listing('10000000-0000-4000-8000-000000000002',
                                'e1000000-0000-4000-8000-000000000005'),
  true,
  'alerta continua alcançando o anúncio visível'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is(
  (select count(*)::int from public.listings
    where id = 'e1000000-0000-4000-8000-000000000001'),
  0,
  'reativado, o anúncio ocultado continua fora do alcance de terceiros'
);
select is(
  (select count(*)::int from public.listing_photos
    where listing_id = 'e1000000-0000-4000-8000-000000000001'),
  0,
  'foto do anúncio ocultado não aparece para terceiros'
);

-- ── Privilégios mínimos das RPCs da fila/resolução ───────────────────────────

reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', '', true);

select function_privs_are(
  'public', 'list_open_reports', array[]::text[],
  'authenticated', array[]::text[],
  'membro não executa list_open_reports'
);
select function_privs_are(
  'public', 'list_open_reports', array[]::text[],
  'service_role', array['EXECUTE']::text[],
  'service_role executa list_open_reports'
);
select function_privs_are(
  'public', 'resolve_report', array['uuid', 'uuid', 'text', 'text'],
  'authenticated', array[]::text[],
  'membro não executa resolve_report'
);
select function_privs_are(
  'public', 'resolve_report', array['uuid', 'uuid', 'text', 'text'],
  'service_role', array['EXECUTE']::text[],
  'service_role executa resolve_report'
);

-- 'remove' em anúncio usa a mesma marca de moderação (listings não tem is_deleted).
insert into public.reports (id, reporter_user_id, target_type, target_id, reason)
values ('f1000000-0000-4000-8000-0000000000aa', '10000000-0000-4000-8000-000000000003',
        'listing', 'e1000000-0000-4000-8000-000000000001', 'spam');
select lives_ok(
  $$ select public.resolve_report('f1000000-0000-4000-8000-0000000000aa',
       '10000000-0000-4000-8000-0000000000d1', 'remove', null) $$,
  'operador remove o anúncio denunciado sem erro'
);
select is(
  (select moderation_hidden from public.listings
    where id = 'e1000000-0000-4000-8000-000000000001'),
  true, 'anúncio removido fica oculto pela moderação'
);

select * from finish();
rollback;
