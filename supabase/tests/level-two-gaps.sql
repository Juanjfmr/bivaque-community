-- Lacunas do nível 2 (migration 20261223120000_level_two_gaps).
--
-- Cobre: familiar com verificação herdada criando evento e grupo; perfil
-- aplicando a régua da policy de eventos para o viewer explícito; evento de
-- grupo privado/comunidade só criado por quem participa; conta suspensa ou em
-- exclusão pedida bloqueando conversa, pergunta em evento, convite familiar e
-- confirmação de e-mail funcional; revogação, expiração, aceite e limpezas de
-- exclusão; e `last_reminder_sent_for` como coluna do nível 2.

begin;

create extension if not exists pgtap with schema extensions;
select plan(66);

\ir fixtures/foundation.inc
\ir fixtures/events.inc
\ir fixtures/authz.inc
\ir fixtures/groups.inc
\ir fixtures/communities.inc

reset role;
select set_config('request.jwt.claim.sub', '', true);

-- ── dados sintéticos das lacunas ────────────────────────────────────────────
-- 011: titular verificado nível 1; 012: familiar dele.
-- 013: aceita convite por código; 014: aceite barrado em exclusão.
-- 015: e-mail funcional; 016: membro aprovado do grupo privado 400..002.

insert into auth.users (id, email)
values
  ('10000000-0000-4000-8000-000000000011', 'holder-level1@example.invalid'),
  ('10000000-0000-4000-8000-000000000012', 'family-level1@example.invalid'),
  ('10000000-0000-4000-8000-000000000013', 'family-accept@example.invalid'),
  ('10000000-0000-4000-8000-000000000014', 'family-delete@example.invalid'),
  ('10000000-0000-4000-8000-000000000015', 'work-email@example.invalid'),
  ('10000000-0000-4000-8000-000000000016', 'grupo-membro@example.invalid');

insert into public.locality_memberships (user_id, locality_id, kind)
values
  ('10000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'current'),
  ('10000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', 'current'),
  ('10000000-0000-4000-8000-000000000015', '00000000-0000-4000-8000-000000000001', 'current'),
  ('10000000-0000-4000-8000-000000000016', '00000000-0000-4000-8000-000000000001', 'current');

insert into private.verification_outcomes (user_id, status, eligibility_class, checked_at)
values
  ('10000000-0000-4000-8000-000000000011', 'verified', 'active_federal_military', now()),
  ('10000000-0000-4000-8000-000000000015', 'verified', 'veteran', now());

insert into private.member_confirmations (user_id, method)
values ('10000000-0000-4000-8000-000000000007', 'document');

insert into public.group_memberships (group_id, user_id, role, status)
values
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000007', 'member', 'approved'),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000016', 'member', 'approved');

-- Vínculo familiar entre 011 (titular nível 1) e 012.
insert into private.family_invitations (
  id, inviter_user_id, token_digest, invitee_email_digest, expires_at,
  status, accepted_by_user_id, accepted_at
)
values (
  '20000000-0000-4000-8000-000000000011',
  '10000000-0000-4000-8000-000000000011',
  decode(repeat('11', 32), 'hex'),
  decode(repeat('22', 32), 'hex'),
  now() + interval '7 days',
  'accepted',
  '10000000-0000-4000-8000-000000000012',
  now()
);

insert into private.family_account_links (invitation_id, holder_user_id, family_user_id)
values (
  '20000000-0000-4000-8000-000000000011',
  '10000000-0000-4000-8000-000000000011',
  '10000000-0000-4000-8000-000000000012'
);

-- Eventos sintéticos: grupo privado, comunidade e o do lembrete (titular nível 1).
insert into public.events (id, organizer_id, locality_id, group_id, title, starts_at, status)
values (
  '30000000-0000-4000-8000-000000000080',
  '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000002',
  'Evento do grupo privado',
  now() + interval '10 days',
  'upcoming'
);

insert into public.events (id, organizer_id, locality_id, community_id, title, starts_at, status)
values (
  '30000000-0000-4000-8000-000000000081',
  '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  '70000000-0000-4000-8000-000000000001',
  'Evento da comunidade',
  now() + interval '11 days',
  'upcoming'
);

insert into public.events (id, organizer_id, locality_id, title, starts_at, status)
values (
  '30000000-0000-4000-8000-000000000083',
  '10000000-0000-4000-8000-000000000012',
  '00000000-0000-4000-8000-000000000001',
  'Evento para lembrete',
  now() + interval '12 days',
  'upcoming'
);

insert into public.events (id, organizer_id, locality_id, group_id, title, starts_at, status)
values (
  '30000000-0000-4000-8000-000000000084',
  '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  'Evento do grupo público',
  now() + interval '16 days',
  'upcoming'
);

-- Convites preparados para os casos de suspensão/exclusão do titular 001.
insert into private.family_invitations (
  id, inviter_user_id, token_digest, invitee_email_digest, expires_at,
  code_hash
)
values
  (
    '20000000-0000-4000-8000-000000000101',
    '10000000-0000-4000-8000-000000000001',
    decode(repeat('a1', 32), 'hex'),
    decode(repeat('a2', 32), 'hex'),
    now() + interval '7 days',
    null
  ),
  (
    '20000000-0000-4000-8000-000000000102',
    '10000000-0000-4000-8000-000000000001',
    decode(repeat('b1', 32), 'hex'),
    extensions.digest(lower(trim('family-accept@example.invalid')), 'sha256'),
    now() + interval '7 days',
    decode(repeat('b3', 32), 'hex')
  ),
  (
    '20000000-0000-4000-8000-000000000103',
    '10000000-0000-4000-8000-000000000001',
    decode(repeat('c1', 32), 'hex'),
    extensions.digest(lower(trim('family-delete@example.invalid')), 'sha256'),
    now() + interval '7 days',
    decode(repeat('c3', 32), 'hex')
  ),
  (
    '20000000-0000-4000-8000-000000000104',
    '10000000-0000-4000-8000-000000000001',
    decode(repeat('d1', 32), 'hex'),
    decode(repeat('d2', 32), 'hex'),
    now() + interval '7 days',
    null
  ),
  (
    '20000000-0000-4000-8000-000000000105',
    '10000000-0000-4000-8000-000000000001',
    decode(repeat('f4', 32), 'hex'),
    decode(repeat('f5', 32), 'hex'),
    now() + interval '7 days',
    null
  );

-- ── 1. familiar herda a verificação para criar evento e grupo ───────────────

select is(
  private.access_level('10000000-0000-4000-8000-000000000002'),
  2,
  'familiar herda o nível 2 do titular confirmado 001'
);

select is_empty(
  $$ select 1 from private.verification_outcomes
     where user_id = '10000000-0000-4000-8000-000000000002' $$,
  'familiar começa sem verificação própria'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  private.is_verified_locality_member('00000000-0000-4000-8000-000000000001'),
  true,
  'familiar com nível herdado é membro verificado da localidade'
);

select lives_ok(
  $$
    insert into public.events (id, organizer_id, locality_id, title, starts_at)
    values (
      '30000000-0000-4000-8000-000000000082',
      '10000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000001',
      'Evento do familiar',
      now() + interval '13 days'
    )
  $$,
  'familiar cria evento'
);

select lives_ok(
  $$
    select public.create_group(
      'Grupo do familiar',
      'public',
      '00000000-0000-4000-8000-000000000001'
    )
  $$,
  'familiar cria grupo'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);

select is(
  private.access_level('10000000-0000-4000-8000-000000000012'),
  1,
  'familiar de titular nível 1 fica no nível 1'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000012', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    insert into public.events (organizer_id, locality_id, title, starts_at)
    values (
      '10000000-0000-4000-8000-000000000012',
      '00000000-0000-4000-8000-000000000001',
      'Evento proibido do familiar nível 1',
      now() + interval '14 days'
    )
  $$,
  '42501',
  'level_two_required',
  'familiar cujo titular é nível 1 não cria evento'
);

select throws_ok(
  $$
    select public.create_group(
      'Grupo proibido do familiar nível 1',
      'public',
      '00000000-0000-4000-8000-000000000001'
    )
  $$,
  '42501',
  'level_two_required',
  'familiar cujo titular é nível 1 não cria grupo'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  private.is_verified_locality_member('00000000-0000-4000-8000-000000000001'),
  false,
  'sem verificação nenhuma não é membro verificado'
);

select throws_ok(
  $$
    select public.create_group(
      'Grupo sem verificação',
      'public',
      '00000000-0000-4000-8000-000000000001'
    )
  $$,
  'P0001',
  'only verified locality members can create groups',
  'sem verificação nenhuma não cria grupo'
);

select throws_ok(
  $$
    insert into public.events (organizer_id, locality_id, title, starts_at)
    values (
      '10000000-0000-4000-8000-000000000004',
      '00000000-0000-4000-8000-000000000001',
      'Evento sem verificação',
      now() + interval '15 days'
    )
  $$,
  '42501',
  'level_two_required',
  'sem verificação nenhuma não cria evento'
);

-- ── 1b. grupo privado/comunidade: só quem participa cria evento ─────────────

-- Nível 2 (007) que não participa do grupo privado 400..002 nem da comunidade
-- 700..001 recebe a recusa da policy de insert.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000007', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    insert into public.events (organizer_id, locality_id, group_id, title, starts_at)
    values (
      '10000000-0000-4000-8000-000000000007',
      '00000000-0000-4000-8000-000000000001',
      '40000000-0000-4000-8000-000000000002',
      'Evento do grupo privado sem participação',
      now() + interval '17 days'
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "events"',
  'nível 2 que não participa do grupo privado não cria evento nele'
);

select throws_ok(
  $$
    insert into public.events (organizer_id, locality_id, community_id, title, starts_at)
    values (
      '10000000-0000-4000-8000-000000000007',
      '00000000-0000-4000-8000-000000000001',
      '70000000-0000-4000-8000-000000000001',
      'Evento da comunidade sem participação',
      now() + interval '18 days'
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "events"',
  'nível 2 que não participa da comunidade não cria evento nela'
);

-- Membro aprovado (001) cria no grupo privado e na comunidade.
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    insert into public.events (organizer_id, locality_id, group_id, title, starts_at)
    values (
      '10000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000001',
      '40000000-0000-4000-8000-000000000002',
      'Evento do grupo privado com participação',
      now() + interval '17 days'
    )
  $$,
  'membro aprovado do grupo privado cria evento nele'
);

select lives_ok(
  $$
    insert into public.events (organizer_id, locality_id, community_id, title, starts_at)
    values (
      '10000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000001',
      '70000000-0000-4000-8000-000000000001',
      'Evento da comunidade com participação',
      now() + interval '18 days'
    )
  $$,
  'membro aprovado da comunidade cria evento nela'
);

-- Pedido pendente (002) no grupo privado e na comunidade não cria.
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    insert into public.events (organizer_id, locality_id, group_id, title, starts_at)
    values (
      '10000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000001',
      '40000000-0000-4000-8000-000000000002',
      'Evento do grupo privado com pedido pendente',
      now() + interval '17 days'
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "events"',
  'pedido pendente no grupo privado não cria evento nele'
);

select throws_ok(
  $$
    insert into public.events (organizer_id, locality_id, community_id, title, starts_at)
    values (
      '10000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000001',
      '70000000-0000-4000-8000-000000000001',
      'Evento da comunidade com pedido pendente',
      now() + interval '18 days'
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "events"',
  'pedido pendente na comunidade não cria evento nela'
);

-- ── 2. perfil: régua da policy de eventos calculada para o viewer ───────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002'
    )
    where id = '30000000-0000-4000-8000-000000000001'
  ),
  1,
  'perfil mostra evento de cidade ao viewer da mesma localidade'
);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002'
    )
    where id = '30000000-0000-4000-8000-000000000080'
  ),
  0,
  'perfil esconde evento de grupo privado de quem não é membro'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000016', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000016'
    )
    where id = '30000000-0000-4000-8000-000000000080'
  ),
  1,
  'perfil mostra evento de grupo privado a membro aprovado'
);

-- Grupo público (400..001): quem é da localidade vê, mesmo sem ser do grupo;
-- quem não é da localidade não vê.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000004'
    )
    where id = '30000000-0000-4000-8000-000000000084'
  ),
  1,
  'perfil mostra evento de grupo público a membro da localidade'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000003'
    )
    where id = '30000000-0000-4000-8000-000000000084'
  ),
  0,
  'perfil esconde evento de grupo público de quem não é da localidade'
);

-- Tira a participação de 001 no grupo privado 400..002 para provar o ramo de
-- quem organiza, não a participação no grupo.
reset role;
select set_config('request.jwt.claim.sub', '', true);
delete from public.group_memberships
 where group_id = '40000000-0000-4000-8000-000000000002'
   and user_id = '10000000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001'
    )
    where id = '30000000-0000-4000-8000-000000000080'
  ),
  1,
  'quem organiza continua vendo o próprio evento de grupo no próprio perfil'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002'
    )
    where id = '30000000-0000-4000-8000-000000000081'
  ),
  0,
  'perfil esconde evento de comunidade de quem não é membro aprovado'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000004'
    )
    where id = '30000000-0000-4000-8000-000000000081'
  ),
  1,
  'perfil mostra evento de comunidade a membro aprovado'
);

-- service_role com auth.uid() nulo: a régua continua sendo o p_viewer_user_id.
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role service_role;

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002'
    )
    where id = '30000000-0000-4000-8000-000000000001'
  ),
  1,
  'service_role mostra evento de cidade pelo viewer explícito'
);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002'
    )
    where id = '30000000-0000-4000-8000-000000000080'
  ),
  0,
  'service_role esconde evento de grupo privado de não membro'
);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000016'
    )
    where id = '30000000-0000-4000-8000-000000000080'
  ),
  1,
  'service_role mostra evento de grupo privado a membro aprovado'
);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002'
    )
    where id = '30000000-0000-4000-8000-000000000081'
  ),
  0,
  'service_role esconde evento de comunidade de não membro'
);

select is(
  (
    select count(*)::integer
    from public.profile_events_for(
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000004'
    )
    where id = '30000000-0000-4000-8000-000000000081'
  ),
  1,
  'service_role mostra evento de comunidade a membro aprovado'
);

-- ── 3. suspensão e exclusão em open_conversation / open_event_question ─────

reset role;
select set_config('request.jwt.claim.sub', '', true);
insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000007');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000007', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.open_conversation(
      '10000000-0000-4000-8000-000000000002',
      'shared_group',
      '40000000-0000-4000-8000-000000000001'
    )
  $$,
  '42501',
  'account cannot write content',
  'suspenso não abre conversa'
);

select throws_ok(
  $$ select public.open_event_question('30000000-0000-4000-8000-000000000001') $$,
  '42501',
  'account cannot write content',
  'suspenso não abre pergunta em evento'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.profile_suspensions
   set expires_at = now() - interval '1 second'
 where user_id = '10000000-0000-4000-8000-000000000007';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000007', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.open_conversation(
      '10000000-0000-4000-8000-000000000002',
      'shared_group',
      '40000000-0000-4000-8000-000000000001'
    )
  $$,
  'suspensão vencida volta a abrir conversa'
);

select lives_ok(
  $$ select public.open_event_question('30000000-0000-4000-8000-000000000001') $$,
  'suspensão vencida volta a abrir pergunta em evento'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000002', now() + interval '15 days');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.open_conversation(
      '10000000-0000-4000-8000-000000000001',
      'accepted_family',
      '20000000-0000-4000-8000-000000000001'
    )
  $$,
  '42501',
  'account unavailable',
  'exclusão pedida não abre conversa'
);

select throws_ok(
  $$ select public.open_event_question('30000000-0000-4000-8000-000000000001') $$,
  '42501',
  'account cannot write content',
  'exclusão pedida não abre pergunta em evento'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
delete from public.account_deletion_requests
 where user_id = '10000000-0000-4000-8000-000000000002';

select lives_ok(
  $$
    insert into public.dm_conversations (participant_a, participant_b, context_type, context_id)
    values (
      '10000000-0000-4000-8000-000000000013',
      '10000000-0000-4000-8000-000000000014',
      'shared_group',
      '40000000-0000-4000-8000-000000000001'
    )
  $$,
  'dm_conversations aceita escrita sem auth.uid()'
);

-- ── 4. suspensão e exclusão em convite familiar ─────────────────────────────

insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.revoke_family_invitation(
      '20000000-0000-4000-8000-000000000104'
    )
  $$,
  'suspenso ainda revoga convite'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);

select is(
  (
    select status::text from private.family_invitations
    where id = '20000000-0000-4000-8000-000000000104'
  ),
  'revoked',
  'revogação por suspenso grava status revoked'
);

select lives_ok(
  $$
    update private.family_invitations
       set status = 'expired'
     where id = '20000000-0000-4000-8000-000000000105'
  $$,
  'expirar convite continua com titular suspenso'
);

select is(
  (
    select status::text from private.family_invitations
    where id = '20000000-0000-4000-8000-000000000105'
  ),
  'expired',
  'expiração grava status expired'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.create_family_invitation(
      decode(repeat('e1', 32), 'hex'),
      decode(repeat('e2', 32), 'hex'),
      null,
      decode(repeat('e3', 32), 'hex')
    )
  $$,
  '42501',
  'account cannot write content',
  'suspenso não cria convite familiar'
);

select throws_ok(
  $$
    select public.resend_family_invitation(
      '20000000-0000-4000-8000-000000000101',
      decode(repeat('a3', 32), 'hex'),
      decode(repeat('a2', 32), 'hex'),
      decode(repeat('a4', 32), 'hex')
    )
  $$,
  '42501',
  'account cannot write content',
  'suspenso não reenvia convite familiar'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role service_role;

select throws_ok(
  $$
    select private.accept_family_invitation(
      decode(repeat('b1', 32), 'hex'),
      '10000000-0000-4000-8000-000000000013'::uuid
    )
  $$,
  '42501',
  'account cannot write content',
  'aceite de convite de titular suspenso falha'
);

select is(
  (
    select status
    from public.family_invite_code_accept(
      decode(repeat('b3', 32), 'hex'),
      '10000000-0000-4000-8000-000000000013'::uuid,
      decode(repeat('b4', 32), 'hex'),
      'Familiar Aceito',
      1
    )
  ),
  'unavailable'::text,
  'aceite por código de titular suspenso responde indisponível'
);

-- Suspensão vencida: volta a poder criar, reenviar e aceitar.
reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.profile_suspensions
   set expires_at = now() - interval '1 second'
 where user_id = '10000000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.create_family_invitation(
      decode(repeat('e1', 32), 'hex'),
      decode(repeat('e2', 32), 'hex'),
      null,
      decode(repeat('e3', 32), 'hex')
    )
  $$,
  'suspensão vencida volta a criar convite'
);

select lives_ok(
  $$
    select public.resend_family_invitation(
      '20000000-0000-4000-8000-000000000101',
      decode(repeat('a5', 32), 'hex'),
      decode(repeat('a2', 32), 'hex'),
      decode(repeat('a6', 32), 'hex')
    )
  $$,
  'suspensão vencida volta a reenviar convite'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role service_role;

select is(
  (
    select status
    from public.family_invite_code_accept(
      decode(repeat('b3', 32), 'hex'),
      '10000000-0000-4000-8000-000000000013'::uuid,
      decode(repeat('b4', 32), 'hex'),
      'Familiar Aceito',
      1
    )
  ),
  'ok'::text,
  'suspensão vencida volta a aceitar convite'
);

-- Exclusão pedida: criar, reenviar e aceitar recusam; limpezas continuam.
reset role;
select set_config('request.jwt.claim.sub', '', true);
delete from public.profile_suspensions
 where user_id = '10000000-0000-4000-8000-000000000001';
insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000001', now() + interval '15 days');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.create_family_invitation(
      decode(repeat('e7', 32), 'hex'),
      decode(repeat('e8', 32), 'hex'),
      null,
      decode(repeat('e9', 32), 'hex')
    )
  $$,
  '42501',
  'account cannot write content',
  'exclusão pedida não cria convite familiar'
);

select throws_ok(
  $$
    select public.resend_family_invitation(
      '20000000-0000-4000-8000-000000000101',
      decode(repeat('a7', 32), 'hex'),
      decode(repeat('a2', 32), 'hex'),
      decode(repeat('a8', 32), 'hex')
    )
  $$,
  '42501',
  'account cannot write content',
  'exclusão pedida não reenvia convite familiar'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role service_role;

select throws_ok(
  $$
    select private.accept_family_invitation(
      decode(repeat('c1', 32), 'hex'),
      '10000000-0000-4000-8000-000000000014'::uuid
    )
  $$,
  '42501',
  'account cannot write content',
  'aceite de convite de titular em exclusão falha'
);

select is(
  (
    select status
    from public.family_invite_code_accept(
      decode(repeat('c3', 32), 'hex'),
      '10000000-0000-4000-8000-000000000014'::uuid,
      decode(repeat('c4', 32), 'hex'),
      'Familiar Exclusao',
      1
    )
  ),
  'unavailable'::text,
  'aceite por código de titular em exclusão responde indisponível'
);

select lives_ok(
  $$ select public.settle_account_possessions('10000000-0000-4000-8000-000000000001') $$,
  'settle_account_possessions continua com convite pendente'
);

select is(
  (
    select count(*)::integer from private.family_invitations
    where id = '20000000-0000-4000-8000-000000000101'
      and status = 'pending'
  ),
  1,
  'convite pendente sobrevive ao settle_account_possessions'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);

select lives_ok(
  $$
    update private.family_invitations
       set status = 'revoked'
     where inviter_user_id = '10000000-0000-4000-8000-000000000001'
       and status = 'pending'
  $$,
  'limpeza da exclusão revoga convites pendentes do titular'
);

select is(
  (
    select count(*)::integer from private.family_invitations
    where inviter_user_id = '10000000-0000-4000-8000-000000000001'
      and status = 'pending'
  ),
  0,
  'limpeza da exclusão não deixa convite pendente'
);

select is(
  (
    select encode(token_digest, 'hex') from private.family_invitations
    where id = '20000000-0000-4000-8000-000000000101'
  ),
  encode(decode(repeat('a5', 32), 'hex'), 'hex'),
  'reenvio com suspensão vencida girou o token'
);

-- ── 5. work_email_begin e work_email_confirm com conta indisponível ─────────

reset role;
select set_config('request.jwt.claim.sub', '', true);

insert into private.work_email_codes (user_id, email_hash, code_hash, expires_at)
values (
  '10000000-0000-4000-8000-000000000015',
  repeat('1', 64),
  repeat('2', 64),
  now() + interval '10 minutes'
);

insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000015');

select throws_ok(
  $$
    select public.work_email_begin(
      '10000000-0000-4000-8000-000000000015',
      repeat('a', 64),
      repeat('b', 64)
    )
  $$,
  '22023',
  'not eligible',
  'work_email_begin recusa conta suspensa'
);

select is(
  public.work_email_confirm(
    '10000000-0000-4000-8000-000000000015',
    repeat('2', 64)
  ),
  'invalid'::text,
  'work_email_confirm recusa conta suspensa'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
update public.profile_suspensions
   set expires_at = now() - interval '1 second'
 where user_id = '10000000-0000-4000-8000-000000000015';

select is(
  (
    select wait_seconds from public.work_email_begin(
      '10000000-0000-4000-8000-000000000015',
      repeat('c', 64),
      repeat('d', 64)
    )
  ),
  0,
  'suspensão vencida volta a iniciar e-mail funcional'
);

select is(
  public.work_email_confirm(
    '10000000-0000-4000-8000-000000000015',
    repeat('d', 64)
  ),
  'confirmed'::text,
  'suspensão vencida volta a confirmar e-mail funcional'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);

delete from private.member_confirmations
 where user_id = '10000000-0000-4000-8000-000000000015';
delete from private.work_email_claims
 where user_id = '10000000-0000-4000-8000-000000000015';
delete from private.work_email_codes
 where user_id = '10000000-0000-4000-8000-000000000015';
delete from private.work_email_sends
 where user_id = '10000000-0000-4000-8000-000000000015';
delete from public.profile_suspensions
 where user_id = '10000000-0000-4000-8000-000000000015';

insert into private.work_email_codes (user_id, email_hash, code_hash, expires_at)
values (
  '10000000-0000-4000-8000-000000000015',
  repeat('3', 64),
  repeat('4', 64),
  now() + interval '10 minutes'
);

insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000015', now() + interval '15 days');

select throws_ok(
  $$
    select public.work_email_begin(
      '10000000-0000-4000-8000-000000000015',
      repeat('e', 64),
      repeat('f', 64)
    )
  $$,
  '22023',
  'not eligible',
  'work_email_begin recusa exclusão pedida'
);

select is(
  public.work_email_confirm(
    '10000000-0000-4000-8000-000000000015',
    repeat('4', 64)
  ),
  'invalid'::text,
  'work_email_confirm recusa exclusão pedida'
);

-- ── 6. last_reminder_sent_for é coluna do nível 2 ───────────────────────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000012', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    update public.events
       set last_reminder_sent_for = date '2026-12-23'
     where id = '30000000-0000-4000-8000-000000000083'
  $$,
  '42501',
  'level_two_required',
  'nível 1 não altera last_reminder_sent_for'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);

select lives_ok(
  $$
    update public.events
       set last_reminder_sent_for = date '2026-12-23'
     where id = '30000000-0000-4000-8000-000000000083'
  $$,
  'escrita sem sessão altera last_reminder_sent_for'
);

select is(
  (
    select last_reminder_sent_for from public.events
    where id = '30000000-0000-4000-8000-000000000083'
  ),
  date '2026-12-23',
  'last_reminder_sent_for gravado pela escrita sem sessão'
);

select * from finish();
rollback;
