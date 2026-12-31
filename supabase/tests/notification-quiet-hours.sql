begin;

create extension if not exists pgtap with schema extensions;
select plan(17);

\ir fixtures/foundation.inc

-- member-one mora em cidade do AM (UTC-4); other-locality fica no padrão (UTC-3).
insert into public.notification_preferences (user_id, quiet_hours)
values
  ('10000000-0000-4000-8000-000000000001', true),
  ('10000000-0000-4000-8000-000000000002', false),
  ('10000000-0000-4000-8000-000000000003', true);

insert into public.notification_channel_preferences (user_id, notification_type, channel, enabled)
values
  ('10000000-0000-4000-8000-000000000001', 'comments', 'push', true),
  ('10000000-0000-4000-8000-000000000002', 'comments', 'push', true);

select ok(
  private.in_quiet_hours('10000000-0000-4000-8000-000000000001', '2026-12-30 02:00+00'),
  'as 22h da cidade o silencio comeca'
);
select ok(
  not private.in_quiet_hours('10000000-0000-4000-8000-000000000001', '2026-12-30 01:59+00'),
  'um minuto antes das 22h ainda avisa'
);
select ok(
  private.in_quiet_hours('10000000-0000-4000-8000-000000000001', '2026-12-30 10:59+00'),
  'as 6h59 ainda e silencio'
);
select ok(
  not private.in_quiet_hours('10000000-0000-4000-8000-000000000001', '2026-12-30 11:00+00'),
  'as 7h o silencio termina'
);
select ok(
  private.in_quiet_hours('10000000-0000-4000-8000-000000000003', '2026-12-30 01:00+00'),
  'o fuso e o da cidade de cada pessoa'
);
select ok(
  not private.in_quiet_hours('10000000-0000-4000-8000-000000000002', '2026-12-30 02:00+00'),
  'quem nao ligou nao tem silencio'
);
select ok(
  not private.in_quiet_hours('10000000-0000-4000-8000-000000000005', '2026-12-30 02:00+00'),
  'quem nunca configurou nao tem silencio'
);

select ok(
  not has_function_privilege('authenticated', 'private.in_quiet_hours(uuid, timestamptz)', 'execute'),
  'o app nao consulta o silencio de ninguem'
);

-- O relogio da transacao nao muda: a funcao trocada (desfeita no rollback) poe
-- member-one dentro do silencio.
create or replace function private.in_quiet_hours(p_user_id uuid, p_at timestamptz default now())
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user_id = '10000000-0000-4000-8000-000000000001'::uuid and p_at is not null;
$$;

insert into public.notifications
  (recipient_user_id, actor_user_id, type, action, target_type, target_id)
values
  ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004',
   'comment', 'created', 'post', '90000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004',
   'comment', 'created', 'post', '90000000-0000-4000-8000-000000000001');

select is(
  (select count(*)::int from public.outbox
    where channel = 'push' and recipient = '10000000-0000-4000-8000-000000000001'),
  0,
  'no silencio nenhum push entra na fila'
);
select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000001' and type = 'comment'),
  1,
  'e o aviso esta na central'
);
select is(
  (select count(*)::int from public.outbox
    where channel = 'push' and recipient = '10000000-0000-4000-8000-000000000002'),
  1,
  'fora do silencio o push entra'
);

-- ── o sino pergunta só sobre a própria pessoa ───────────────────────────────

select ok(
  not has_function_privilege('anon', 'public.my_quiet_hours_now()', 'execute'),
  'visitante nao consulta o silencio'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select ok(public.my_quiet_hours_now(), 'quem esta no silencio recebe verdadeiro');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select ok(not public.my_quiet_hours_now(), 'quem esta fora do silencio recebe falso');
select set_config('request.jwt.claim.sub', '', true);
select ok(not public.my_quiet_hours_now(), 'sem sessao nao ha silencio');
reset role;

-- ── Chave Familiar ──────────────────────────────────────────────────────────

update public.notification_preferences set invitation_updates = false
 where user_id = '10000000-0000-4000-8000-000000000001';

insert into private.family_invitations
  (id, inviter_user_id, token_digest, invitee_email_digest, expires_at)
values
  ('21000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   extensions.digest('a', 'sha256'), extensions.digest('b', 'sha256'), now() + interval '1 day'),
  ('21000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003',
   extensions.digest('c', 'sha256'), extensions.digest('d', 'sha256'), now() + interval '1 day');

update private.family_invitations
   set status = 'accepted', accepted_at = now(),
       accepted_by_user_id = '10000000-0000-4000-8000-000000000004'
 where id::text like '21000000-%';

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000001'
      and type = 'invitation_accepted'),
  0,
  'quem desligou a Chave Familiar nao recebe o aviso'
);
select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000003'
      and type = 'invitation_accepted'),
  1,
  'quem deixou ligada recebe'
);

select * from finish();
rollback;
