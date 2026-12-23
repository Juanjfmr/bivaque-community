begin;

create extension if not exists pgtap with schema extensions;
select plan(12);

\ir fixtures/foundation.inc
\ir fixtures/dm.inc

insert into private.member_confirmations (user_id, method)
select user_id, 'document' from private.verification_outcomes
where user_id in ('10000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000010')
on conflict do nothing;

-- Conversa entre 008 (remetente) e 009 (destinatário), com contexto de grupo.
insert into public.dm_conversations (
  id, participant_a, participant_b, context_type, context_id
)
values (
  'd0000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000008',
  '10000000-0000-4000-8000-000000000009',
  'shared_group',
  '40000000-0000-4000-8000-000000000001'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '10000000-0000-4000-8000-000000000008',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.send_conversation_message(
      'd0000000-0000-4000-8000-000000000001',
      'Oi, tudo bem?'
    )
  $$,
  'conta disponível envia mensagem'
);

-- Remetente suspenso.
reset role;
insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000008');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '10000000-0000-4000-8000-000000000008',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.send_conversation_message(
      'd0000000-0000-4000-8000-000000000001',
      'Mensagem de conta suspensa.'
    )
  $$,
  '42501',
  'conversation participant unavailable',
  'remetente suspenso não envia'
);

-- Destinatário suspenso.
reset role;
delete from public.profile_suspensions
 where user_id = '10000000-0000-4000-8000-000000000008';
insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000009');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '10000000-0000-4000-8000-000000000008',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.send_conversation_message(
      'd0000000-0000-4000-8000-000000000001',
      'Mensagem para conta suspensa.'
    )
  $$,
  '42501',
  'conversation participant unavailable',
  'destinatário suspenso não recebe'
);

-- Prazo futuro mantém o veto também na RPC SECURITY DEFINER.
reset role;
update public.profile_suspensions set expires_at = now() + interval '1 day'
 where user_id = '10000000-0000-4000-8000-000000000009';
set local role authenticated;
select throws_ok(
  $$select public.send_conversation_message(
    'd0000000-0000-4000-8000-000000000001', 'Prazo ativo do destinatário')$$,
  '42501', 'conversation participant unavailable', 'destinatário com prazo ativo veta RPC'
);

-- No instante do vencimento, não depende da limpeza pelo cron.
reset role;
update public.profile_suspensions set expires_at = now()
 where user_id = '10000000-0000-4000-8000-000000000009';
set local role authenticated;
select lives_ok(
  $$select public.send_conversation_message(
      'd0000000-0000-4000-8000-000000000001',
      'Prazo do destinatário encerrado'
    )$$,
  'destinatário com prazo vencido recebe a primeira mensagem pela RPC'
);
select lives_ok(
  $$select public.send_conversation_message(
    'd0000000-0000-4000-8000-000000000001', 'Destinatário liberado por prazo')$$,
  'destinatário com prazo vencido recebe pela RPC'
);

reset role;
insert into public.profile_suspensions(user_id, expires_at) values (
  '10000000-0000-4000-8000-000000000008', now() + interval '1 day'
);
set local role authenticated;
select throws_ok(
  $$select public.send_conversation_message(
    'd0000000-0000-4000-8000-000000000001', 'Prazo ativo do remetente')$$,
  '42501', 'conversation participant unavailable', 'remetente com prazo ativo veta RPC'
);
reset role;
update public.profile_suspensions set expires_at = now() - interval '1 second'
 where user_id = '10000000-0000-4000-8000-000000000008';
set local role authenticated;
select lives_ok(
  $$select public.send_conversation_message(
      'd0000000-0000-4000-8000-000000000001',
      'Prazo do remetente encerrado'
    )$$,
  'remetente com prazo vencido envia a primeira mensagem pela RPC'
);
select lives_ok(
  $$select public.send_conversation_message(
    'd0000000-0000-4000-8000-000000000001', 'Remetente liberado por prazo')$$,
  'remetente com prazo vencido envia pela RPC'
);

-- Exclusão continua vetada mesmo com suspensão vencida.
-- Remetente com exclusão pedida.
reset role;
delete from public.profile_suspensions
 where user_id = '10000000-0000-4000-8000-000000000009';
insert into public.account_deletion_requests (user_id, due_at)
values (
  '10000000-0000-4000-8000-000000000008',
  now() + interval '15 days'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '10000000-0000-4000-8000-000000000008',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.send_conversation_message(
      'd0000000-0000-4000-8000-000000000001',
      'Mensagem de conta em exclusão.'
    )
  $$,
  '42501',
  'account unavailable',
  'remetente com exclusão pedida não envia'
);

-- Destinatário com exclusão pedida.
reset role;
delete from public.account_deletion_requests
 where user_id = '10000000-0000-4000-8000-000000000008';
insert into public.account_deletion_requests (user_id, due_at)
values (
  '10000000-0000-4000-8000-000000000009',
  now() + interval '15 days'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '10000000-0000-4000-8000-000000000008',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.send_conversation_message(
      'd0000000-0000-4000-8000-000000000001',
      'Mensagem para conta em exclusão.'
    )
  $$,
  '42501',
  'recipient unavailable',
  'destinatário com exclusão pedida não recebe'
);

-- Defesa em profundidade: mesmo fora da RPC (aqui como postgres, que ainda tem
-- INSERT), o gatilho veta a escrita para quem pediu exclusão.
reset role;
select throws_ok(
  $$
    insert into public.dm_messages (conversation_id, sender_id, content)
    values (
      'd0000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000008',
      'Escrita direta para conta em exclusão.'
    )
  $$,
  '42501',
  'conversation participant unavailable',
  'gatilho veta escrita direta para destinatário com exclusão pedida'
);

select * from finish();
rollback;
