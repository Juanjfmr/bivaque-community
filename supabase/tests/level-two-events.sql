-- Nível 2 em eventos (migration 20261223010000_level_two_events).
--
-- Nível 1 lista e abre eventos, confirma presença e cancela/conclui o próprio;
-- perguntar a quem organiza abre conversa e é do nível 2; criar/editar e ver o
-- local exato (`venue`) também são do nível 2. O local sai pela função
-- (`read_event_venues`), que respeita a RLS da sessão.

begin;

create extension if not exists pgtap with schema extensions;
select plan(27);

\ir fixtures/foundation.inc
\ir fixtures/events.inc
\ir fixtures/trust.inc
\ir fixtures/authz.inc
\ir fixtures/groups.inc

-- Eventos de fixture: ...070/071/072 do organizador 007 (nível 1), e ...073 em
-- grupo privado do qual 002 não é membro (fora do alcance da RLS).
reset role;
select set_config('request.jwt.claim.sub', '', true);

select lives_ok(
  $$
    insert into public.events (id, organizer_id, locality_id, title, venue, starts_at, status)
    values (
      '30000000-0000-4000-8000-000000000070',
      '10000000-0000-4000-8000-000000000007',
      '00000000-0000-4000-8000-000000000001',
      'Evento do nível 1',
      'Sala 7',
      now() + interval '2 days',
      'upcoming'
    )
  $$,
  'sessão sem auth.uid() insere'
);

insert into public.events (id, organizer_id, locality_id, title, venue, starts_at, status)
values
  (
    '30000000-0000-4000-8000-000000000071',
    '10000000-0000-4000-8000-000000000007',
    '00000000-0000-4000-8000-000000000001',
    'Cancelado do nível 1',
    'Sala 7',
    now() + interval '3 days',
    'cancelled'
  ),
  (
    '30000000-0000-4000-8000-000000000072',
    '10000000-0000-4000-8000-000000000007',
    '00000000-0000-4000-8000-000000000001',
    'Concluir do nível 1',
    'Sala 7',
    now() + interval '4 days',
    'upcoming'
  );

insert into public.events (
  id, organizer_id, locality_id, group_id, title, venue, starts_at, status
)
values (
  '30000000-0000-4000-8000-000000000073',
  '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000002',
  'Evento fechado do clube',
  'Segredo',
  now() + interval '5 days',
  'upcoming'
);

-- O familiar (002) é testado SEM verificação própria: o acesso vem só da
-- herança do titular 001. A fixture trust.inc semeia uma linha própria para
-- ele, que sai aqui antes do caso.
delete from private.verification_outcomes
where user_id = '10000000-0000-4000-8000-000000000002';
select is_empty(
  $$ select 1 from private.verification_outcomes
     where user_id = '10000000-0000-4000-8000-000000000002' $$,
  'familiar não tem verificação própria'
);

select is(
  private.access_level('10000000-0000-4000-8000-000000000007'),
  1,
  'member-three verificado sem confirmação está no nível 1'
);

select is(
  private.access_level('10000000-0000-4000-8000-000000000002'),
  2,
  'familiar herda o nível 2 do titular confirmado'
);

-- ── Nível 1: member-three (007) ─────────────────────────────────────────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000007', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    insert into public.events (organizer_id, locality_id, title, starts_at)
    values (
      '10000000-0000-4000-8000-000000000007',
      '00000000-0000-4000-8000-000000000001',
      'Evento novo do nível 1',
      now() + interval '6 days'
    )
  $$,
  '42501',
  'level_two_required',
  'nível 1 não insere evento'
);

select throws_ok(
  $$
    update public.events set title = 'Título editado pelo nível 1'
    where id = '30000000-0000-4000-8000-000000000070'
  $$,
  '42501',
  'level_two_required',
  'nível 1 não edita título do próprio evento'
);

select throws_ok(
  $$
    update public.events set venue = 'Outro lugar'
    where id = '30000000-0000-4000-8000-000000000070'
  $$,
  '42501',
  'level_two_required',
  'nível 1 não edita venue do próprio evento'
);

select throws_ok(
  $$
    update public.events
    set cover_path = '10000000-0000-4000-8000-000000000007/capa.webp'
    where id = '30000000-0000-4000-8000-000000000070'
  $$,
  '42501',
  'level_two_required',
  'nível 1 não edita cover_path do próprio evento'
);

select throws_ok(
  $$
    update public.events
    set recurrence_type = 'monthly_day_of_month',
        recurrence_day_of_month = 15
    where id = '30000000-0000-4000-8000-000000000070'
  $$,
  '42501',
  'level_two_required',
  'nível 1 não edita a recorrência do próprio evento'
);

select throws_ok(
  $$
    update public.events set status = 'upcoming'
    where id = '30000000-0000-4000-8000-000000000071'
  $$,
  '42501',
  'level_two_required',
  'nível 1 não reabre evento cancelado'
);

select throws_ok(
  $$
    update public.events set status = 'completed'
    where id = '30000000-0000-4000-8000-000000000071'
  $$,
  '42501',
  'level_two_required',
  'nível 1 não conclui evento cancelado'
);

select throws_ok(
  $$
    select venue from public.events
    where id = '30000000-0000-4000-8000-000000000001'
  $$,
  '42501',
  null,
  'nível 1 não lê a coluna venue direto'
);

select throws_ok(
  $$
    select id from public.events where venue = 'Parque Municipal'
  $$,
  '42501',
  null,
  'nível 1 não filtra por venue'
);

select results_eq(
  $$
    select venue
    from public.read_event_venues(array['30000000-0000-4000-8000-000000000001']::uuid[])
    where event_id = '30000000-0000-4000-8000-000000000001'
  $$,
  $$ values (null::text) $$,
  'nível 1 não lê o local de evento alheio pela função'
);

select results_eq(
  $$
    select title, status::text, starts_at, ends_at, organizer_id
    from public.events
    where id = '30000000-0000-4000-8000-000000000001'
  $$,
  $$
    values (
      'Encontro no Parque'::text,
      'upcoming'::text,
      '2026-08-15 09:00:00+00'::timestamptz,
      '2026-08-15 12:00:00+00'::timestamptz,
      '10000000-0000-4000-8000-000000000001'::uuid
    )
  $$,
  'nível 1 lê as outras colunas do evento'
);

select is(
  (
    select venue
    from public.read_event_venues(array['30000000-0000-4000-8000-000000000070']::uuid[])
    where event_id = '30000000-0000-4000-8000-000000000070'
  ),
  'Sala 7'::text,
  'organizador nível 1 lê o próprio local pela função'
);

select lives_ok(
  $$
    update public.events set status = 'cancelled'
    where id = '30000000-0000-4000-8000-000000000070'
  $$,
  'nível 1 cancela o próprio evento'
);

select lives_ok(
  $$
    select public.complete_event(
      '30000000-0000-4000-8000-000000000072',
      '10000000-0000-4000-8000-000000000007'
    )
  $$,
  'complete_event funciona no nível 1'
);

select is(
  (
    select status::text from public.events
    where id = '30000000-0000-4000-8000-000000000072'
  ),
  'completed'::text,
  'complete_event concluiu o evento do nível 1'
);

select lives_ok(
  $$
    insert into public.event_rsvps (event_id, user_id, status)
    values (
      '30000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000007',
      'going'
    )
  $$,
  'RSVP continua no nível 1'
);

-- ── Nível 2: member-two (002), familiar do titular confirmado 001 ──────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select venue from public.events
    where id = '30000000-0000-4000-8000-000000000001'
  $$,
  '42501',
  null,
  'nível 2 não lê a coluna venue direto'
);

select is(
  (
    select venue
    from public.read_event_venues(array['30000000-0000-4000-8000-000000000001']::uuid[])
    where event_id = '30000000-0000-4000-8000-000000000001'
  ),
  'Parque Municipal'::text,
  'nível 2 lê o venue pela função'
);

select lives_ok(
  $$
    insert into public.events (id, organizer_id, locality_id, title, venue, starts_at)
    values (
      '30000000-0000-4000-8000-000000000074',
      '10000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000001',
      'Evento do familiar',
      'Casa do familiar',
      now() + interval '7 days'
    )
  $$,
  'familiar herda o nível 2 e cria evento'
);

select lives_ok(
  $$
    update public.events
    set title = 'Evento do familiar editado',
        venue = 'Casa nova'
    where id = '30000000-0000-4000-8000-000000000074'
  $$,
  'familiar herda o nível 2 e edita título e venue'
);

select is_empty(
  $$
    select 1
    from public.read_event_venues(array['30000000-0000-4000-8000-000000000073']::uuid[])
  $$,
  'evento fora do alcance da RLS não aparece na função nem para nível 2'
);

-- ── anon sem execute nas funções ────────────────────────────────────────────

reset role;

select ok(
  not has_function_privilege('anon', 'public.read_event_venues(uuid[])', 'EXECUTE'),
  'anon sem execute em read_event_venues'
);

select ok(
  not has_function_privilege('anon', 'private.event_venue(uuid)', 'EXECUTE'),
  'anon sem execute em event_venue'
);

select * from finish();
rollback;
