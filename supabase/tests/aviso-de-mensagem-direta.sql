-- Aviso de mensagem direta: conversa de anúncio e demais contextos.
--
-- Positivo: cada contexto que não avisava (listing, provider, shared_group,
-- shared_event, recommendation_thread, accepted_family) avisa o outro
-- participante com direct_message/message/conversation, com o remetente como
-- ator, sem auto-aviso e sem copiar o texto.
-- Negativo: preferência messages desligada, bloqueio nos dois sentidos, conta
-- suspensa, exclusão pedida, repetição (um aviso não lido por conversa),
-- reenvio com a mesma chave, event_question sem duplicar, service_request sem
-- aviso novo, lido pelo RPC libera novo aviso, terceiro não marca aviso alheio,
-- pedido antigo sem aviso direct_message na primeira resposta (e avisando nas
-- seguintes), e terceiro que não vê o aviso pela RLS.
-- Fixtures sintéticas (example.invalid), transacionais.

begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

\ir fixtures/foundation.inc
\ir fixtures/dm.inc
\ir fixtures/communities.inc

-- Membros do dm.inc (008, 009, 010) também no nível 2.
insert into private.member_confirmations (user_id, method)
select user_id, 'document' from private.verification_outcomes
where user_id in (
  '10000000-0000-4000-8000-000000000008',
  '10000000-0000-4000-8000-000000000009',
  '10000000-0000-4000-8000-000000000010'
)
on conflict do nothing;

-- Quarta pessoa no nível 2, para os contextos que precisam de outro par.
insert into auth.users (id, email)
values ('10000000-0000-4000-8000-000000000011', 'member-dm-d@example.invalid');
insert into private.verification_outcomes (user_id, status, eligibility_class, checked_at)
values ('10000000-0000-4000-8000-000000000011', 'verified', 'veteran', '2026-08-02 12:00:00+00');
insert into private.member_confirmations (user_id, method)
values ('10000000-0000-4000-8000-000000000011', 'document');

-- Conversas: uma por contexto. O par (008, 010) é o bloqueado do dm.inc e só
-- serve ao caso negativo de bloqueio.
insert into public.dm_conversations (id, participant_a, participant_b, context_type, context_id)
values
  ('41000000-0000-4000-8000-000000000101', '10000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000009', 'listing', 'a1000000-0000-4000-8000-000000000001'),
  ('41000000-0000-4000-8000-000000000102', '10000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000010', 'provider', '30000000-0000-4000-8000-000000000025'),
  ('41000000-0000-4000-8000-000000000103', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000008', 'shared_group', '40000000-0000-4000-8000-000000000001'),
  ('41000000-0000-4000-8000-000000000104', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000009', 'shared_event', '40000000-0000-4000-8000-000000000010'),
  ('41000000-0000-4000-8000-000000000105', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000010', 'recommendation_thread', '40000000-0000-4000-8000-000000000020'),
  ('41000000-0000-4000-8000-000000000106', '10000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000011', 'accepted_family', '20000000-0000-4000-8000-000000000001'),
  ('41000000-0000-4000-8000-000000000107', '10000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000011', 'event_question', '30000000-0000-4000-8000-000000000001'),
  ('41000000-0000-4000-8000-000000000108', '10000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000011', 'service_request', '60000000-0000-4000-8000-000000000001'),
  ('41000000-0000-4000-8000-000000000109', '10000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000010', 'shared_group', '40000000-0000-4000-8000-000000000001'),
  ('41000000-0000-4000-8000-000000000110', '10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000011', 'provider', '30000000-0000-4000-8000-000000000026');

-- Pedido antigo: a conversa tem contexto provider, não service_request.
insert into public.provider_accounts (auth_user_id, invited_by, community_id, locality_id)
values (
  '10000000-0000-4000-8000-000000000011',
  '10000000-0000-4000-8000-000000000001',
  '70000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001'
);
insert into public.provider_profiles (id, owner_user_id, display_name, category)
values (
  '30000000-0000-4000-8000-000000000026',
  '10000000-0000-4000-8000-000000000011',
  'Prestador Pedido Antigo',
  'assistencia_tecnica'
);
insert into public.service_requests
  (id, requester_user_id, provider_id, provider_user_id, category, description, status, conversation_id)
values (
  '60000000-0000-4000-8000-000000000010',
  '10000000-0000-4000-8000-000000000010',
  '30000000-0000-4000-8000-000000000026',
  '10000000-0000-4000-8000-000000000011',
  'assistencia_tecnica',
  'Pedido antigo compartilhando a conversa do par',
  'open',
  '41000000-0000-4000-8000-000000000110'
);

-- ── listing: avisa o outro participante e não copia o texto ────────────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000008', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000101', 'conteudo-secreto-listing');
reset role;

select is(
  (select type::text || '/' || action || '/' || target_type || '/' || target_id::text || '/' || actor_user_id::text || '/' || recipient_user_id::text
     from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000101'
      and recipient_user_id = '10000000-0000-4000-8000-000000000009'),
  'direct_message/message/conversation/41000000-0000-4000-8000-000000000101/10000000-0000-4000-8000-000000000008/10000000-0000-4000-8000-000000000009',
  'listing avisa o destinatário com direct_message/message/conversation'
);

select is(
  (select count(*)::int from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000101'
      and recipient_user_id = '10000000-0000-4000-8000-000000000008'),
  0,
  'quem envia não recebe aviso da própria mensagem'
);

select is(
  (select count(*)::int from public.notifications n
    where n::text ilike '%conteudo-secreto-listing%'),
  0,
  'o texto da mensagem não é copiado para o aviso'
);

-- RLS: o destinatário lê o aviso, terceiro não.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000009', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select is(
  (select count(*)::int from public.notifications where target_id = '41000000-0000-4000-8000-000000000101'),
  1,
  'destinatário vê o próprio aviso'
);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000010', true);
select is(
  (select count(*)::int from public.notifications where target_id = '41000000-0000-4000-8000-000000000101'),
  0,
  'terceiro não vê o aviso da conversa alheia'
);
reset role;

-- ── demais contextos que não avisavam ───────────────────────────────────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000009', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000102', 'Mensagem provider');
reset role;

select is(
  (select type::text || '/' || action || '/' || target_type || '/' || target_id::text || '/' || actor_user_id::text || '/' || recipient_user_id::text
     from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000102'
      and recipient_user_id = '10000000-0000-4000-8000-000000000010'),
  'direct_message/message/conversation/41000000-0000-4000-8000-000000000102/10000000-0000-4000-8000-000000000009/10000000-0000-4000-8000-000000000010',
  'provider avisa o outro participante'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000103', 'Mensagem shared_group');
reset role;

select is(
  (select type::text || '/' || action || '/' || target_type || '/' || target_id::text || '/' || actor_user_id::text || '/' || recipient_user_id::text
     from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000103'
      and recipient_user_id = '10000000-0000-4000-8000-000000000008'),
  'direct_message/message/conversation/41000000-0000-4000-8000-000000000103/10000000-0000-4000-8000-000000000001/10000000-0000-4000-8000-000000000008',
  'shared_group avisa o outro participante'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000104', 'Mensagem shared_event');
reset role;

select is(
  (select type::text || '/' || action || '/' || target_type || '/' || target_id::text || '/' || actor_user_id::text || '/' || recipient_user_id::text
     from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000104'
      and recipient_user_id = '10000000-0000-4000-8000-000000000009'),
  'direct_message/message/conversation/41000000-0000-4000-8000-000000000104/10000000-0000-4000-8000-000000000001/10000000-0000-4000-8000-000000000009',
  'shared_event avisa o outro participante'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000010', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000105', 'Mensagem recommendation_thread');
reset role;

select is(
  (select type::text || '/' || action || '/' || target_type || '/' || target_id::text || '/' || actor_user_id::text || '/' || recipient_user_id::text
     from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000105'
      and recipient_user_id = '10000000-0000-4000-8000-000000000001'),
  'direct_message/message/conversation/41000000-0000-4000-8000-000000000105/10000000-0000-4000-8000-000000000010/10000000-0000-4000-8000-000000000001',
  'recommendation_thread avisa o outro participante'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000011', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000106', 'Mensagem accepted_family');
reset role;

select is(
  (select type::text || '/' || action || '/' || target_type || '/' || target_id::text || '/' || actor_user_id::text || '/' || recipient_user_id::text
     from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000106'
      and recipient_user_id = '10000000-0000-4000-8000-000000000008'),
  'direct_message/message/conversation/41000000-0000-4000-8000-000000000106/10000000-0000-4000-8000-000000000011/10000000-0000-4000-8000-000000000008',
  'accepted_family avisa o outro participante'
);

-- ── sem inundar: um aviso não lido por conversa; lido, avisa de novo ────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000008', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000101', 'Segunda mensagem com aviso ainda não lido');
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000009'
      and target_id = '41000000-0000-4000-8000-000000000101'),
  1,
  'segunda mensagem com aviso não lido não cria outro aviso'
);

update public.notifications
   set read_at = now()
 where recipient_user_id = '10000000-0000-4000-8000-000000000009'
   and target_id = '41000000-0000-4000-8000-000000000101'
   and read_at is null;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000008', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000101', 'Mensagem depois de lido', 'chave-repetida');
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000009'
      and target_id = '41000000-0000-4000-8000-000000000101'),
  2,
  'aviso lido libera um novo aviso na próxima mensagem'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000008', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000101', 'Reenvio da mesma chave', 'chave-repetida');
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000009'
      and target_id = '41000000-0000-4000-8000-000000000101'),
  2,
  'reenviar a mesma chave não cria outro aviso'
);

-- ── lido pelo RPC: marca o aviso da própria pessoa e libera o próximo ────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000008', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$select public.mark_conversation_read('41000000-0000-4000-8000-000000000103')$$,
  'destinatário marca a conversa como lida pelo RPC'
);
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000008'
      and type = 'direct_message'
      and target_type = 'conversation'
      and target_id = '41000000-0000-4000-8000-000000000103'
      and read_at is null),
  0,
  'RPC marca como lido o aviso de mensagem direta da própria pessoa na conversa'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000103', 'Mensagem depois de lida pelo RPC');
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000008'
      and target_id = '41000000-0000-4000-8000-000000000103'
      and type = 'direct_message'),
  2,
  'lido pelo RPC libera um novo aviso na próxima mensagem'
);

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000008'
      and target_id = '41000000-0000-4000-8000-000000000103'
      and type = 'direct_message'
      and read_at is null),
  1,
  'o novo aviso nasce não lido'
);

-- ── terceiro não marca aviso alheio ─────────────────────────────────────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000010', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$select public.mark_conversation_read('41000000-0000-4000-8000-000000000103')$$,
  '42501',
  'not a participant',
  'terceiro não marca a conversa como lida'
);
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000008'
      and target_id = '41000000-0000-4000-8000-000000000103'
      and type = 'direct_message'
      and read_at is null),
  1,
  'terceiro não marca o aviso alheio'
);

-- O outro participante que lê também não marca o aviso de 008.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select lives_ok(
  $$select public.mark_conversation_read('41000000-0000-4000-8000-000000000103')$$,
  'outro participante marca a própria leitura'
);
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000008'
      and target_id = '41000000-0000-4000-8000-000000000103'
      and type = 'direct_message'
      and read_at is null),
  1,
  'ler a conversa não marca o aviso do outro participante'
);

-- ── preferência messages desligada ──────────────────────────────────────────

insert into public.notification_preferences (user_id, messages)
values ('10000000-0000-4000-8000-000000000011', false)
on conflict (user_id) do update set messages = false;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000008', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000106', 'Mensagem com preferência desligada');
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000011'
      and target_id = '41000000-0000-4000-8000-000000000106'),
  0,
  'preferência messages=false suprime o aviso da mensagem nova'
);

update public.notification_preferences
   set messages = true
 where user_id = '10000000-0000-4000-8000-000000000011';

-- ── event_question: o gatilho antigo continua sendo o único a avisar ─────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000011', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000107', 'Mensagem event_question');
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000009'
      and type = 'direct_message'
      and target_id = '41000000-0000-4000-8000-000000000107'),
  1,
  'event_question gera um único aviso, sem duplicar'
);

select is(
  (select action from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000009'
      and type = 'direct_message'
      and target_id = '41000000-0000-4000-8000-000000000107'),
  'question',
  'event_question mantém a action question do gatilho antigo'
);

-- ── service_request: o aviso novo não entra (ADR-20260922) ──────────────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000008', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000108', 'Mensagem service_request');
reset role;

select is(
  (select count(*)::int from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000108'
      and type = 'direct_message'),
  0,
  'service_request não recebe o aviso novo (evita duplicar a primeira resposta)'
);

-- ── pedido antigo (conversa fora do contexto service_request) ───────────────

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000011', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000110', 'Primeira resposta do prestador');
reset role;

select is(
  (select count(*)::int from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000110'
      and type = 'direct_message'),
  0,
  'pedido antigo: a primeira resposta não gera aviso direct_message'
);

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000010'
      and target_id = '60000000-0000-4000-8000-000000000010'
      and type = 'service_request'
      and action = 'provider_first_reply'),
  1,
  'pedido antigo: a primeira resposta já é avisada como service_request'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000011', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select public.send_conversation_message('41000000-0000-4000-8000-000000000110', 'Segunda resposta do prestador');
reset role;

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000010'
      and target_id = '41000000-0000-4000-8000-000000000110'
      and type = 'direct_message'),
  1,
  'pedido antigo: as mensagens seguintes avisam como direct_message'
);

-- ── bloqueio nos dois sentidos ──────────────────────────────────────────────

insert into public.dm_messages (conversation_id, sender_id, content)
values
  ('41000000-0000-4000-8000-000000000109', '10000000-0000-4000-8000-000000000008', 'Do bloqueador para o bloqueado'),
  ('41000000-0000-4000-8000-000000000109', '10000000-0000-4000-8000-000000000010', 'Do bloqueado para o bloqueador');

select is(
  (select count(*)::int from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000109'
      and recipient_user_id = '10000000-0000-4000-8000-000000000010'),
  0,
  'quem foi bloqueado não recebe aviso de quem o bloqueou'
);

select is(
  (select count(*)::int from public.notifications
    where target_id = '41000000-0000-4000-8000-000000000109'
      and recipient_user_id = '10000000-0000-4000-8000-000000000008'),
  0,
  'quem bloqueou não recebe aviso de quem foi bloqueado'
);

-- ── conta suspensa e exclusão pedida não recebem ────────────────────────────

insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000008');

select throws_ok(
  $$ insert into public.dm_messages (conversation_id, sender_id, content)
     values ('41000000-0000-4000-8000-000000000106', '10000000-0000-4000-8000-000000000011', 'Mensagem para conta suspensa') $$,
  '42501',
  'conversation participant unavailable',
  'mensagem para conta suspensa é recusada'
);

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000008'
      and target_id = '41000000-0000-4000-8000-000000000106'),
  1,
  'conta suspensa não ganha aviso novo'
);

delete from public.profile_suspensions
 where user_id = '10000000-0000-4000-8000-000000000008';

insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000008', now() + interval '30 days');

select throws_ok(
  $$ insert into public.dm_messages (conversation_id, sender_id, content)
     values ('41000000-0000-4000-8000-000000000106', '10000000-0000-4000-8000-000000000011', 'Mensagem para conta em exclusão') $$,
  '42501',
  'conversation participant unavailable',
  'mensagem para conta com exclusão pedida é recusada'
);

select is(
  (select count(*)::int from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000008'
      and target_id = '41000000-0000-4000-8000-000000000106'),
  1,
  'conta com exclusão pedida não ganha aviso novo'
);

-- ── função privada: security definer, search_path vazio e sem execute ───────

select ok(
  (select p.prosecdef
          and p.proconfig::text like '%search_path=%'
          and n.nspname = 'private'
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where p.proname = 'notify_dm_message_recipient'
      and p.pronargs = 0),
  'função em private, security definer e com search_path fixo'
);

select ok(
  not has_function_privilege('anon', 'private.notify_dm_message_recipient()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'private.notify_dm_message_recipient()', 'EXECUTE')
  and not has_function_privilege('service_role', 'private.notify_dm_message_recipient()', 'EXECUTE'),
  'ninguém executa a função do gatilho diretamente'
);

select * from finish();
rollback;
