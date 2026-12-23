-- Correções do aviso de mensagem direta (achados da revisão de segurança):
--   1. ler a conversa marca como lidos os avisos de mensagem direta da própria
--      pessoa naquela conversa (criados até o instante visto), liberando o
--      próximo aviso;
--   2. envios simultâneos serializam por conversa e destinatário antes de
--      conferir o aviso não lido, sem inundar (e sem índice novo);
--   3. pedido antigo, cuja conversa não tem contexto service_request, não ganha
--      o aviso novo quando a mensagem é a primeira resposta que
--      send_conversation_message já avisa como service_request; as seguintes
--      continuam avisando.

create or replace function public.mark_conversation_read(
  p_conversation_id uuid,
  p_seen_at timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_seen timestamptz := least(coalesce(p_seen_at, now()), now());
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not exists (
    select 1
      from public.dm_conversations c
     where c.id = p_conversation_id
       and (c.participant_a = v_me or c.participant_b = v_me)
  ) then
    raise exception 'not a participant' using errcode = '42501';
  end if;

  insert into public.dm_read_states (conversation_id, user_id, last_read_at)
  values (p_conversation_id, v_me, v_seen)
  on conflict (conversation_id, user_id)
  do update set last_read_at = greatest(public.dm_read_states.last_read_at, excluded.last_read_at);

  -- Só os avisos da própria pessoa nesta conversa e já criados.
  update public.notifications n
     set read_at = v_seen
   where n.recipient_user_id = v_me
     and n.type = 'direct_message'
     and n.target_type = 'conversation'
     and n.target_id = p_conversation_id
     and n.created_at <= v_seen
     and n.read_at is null;
end;
$$;

revoke all on function public.mark_conversation_read(uuid, timestamptz) from public, anon;
grant execute on function public.mark_conversation_read(uuid, timestamptz) to authenticated;

create or replace function private.notify_dm_message_recipient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation public.dm_conversations%rowtype;
  v_recipient uuid;
  v_service_request_status public.service_request_status;
  v_service_request_sender uuid;
begin
  select * into v_conversation
  from public.dm_conversations c
  where c.id = new.conversation_id;

  if not found then
    return new;
  end if;

  if v_conversation.context_type in ('event_question', 'service_request') then
    return new;
  end if;

  v_recipient := case
    when v_conversation.participant_a = new.sender_id then v_conversation.participant_b
    else v_conversation.participant_a
  end;

  if v_recipient is null or v_recipient = new.sender_id then
    return new;
  end if;

  if private.account_unavailable(v_recipient) or private.account_unavailable(new.sender_id) then
    return new;
  end if;

  if exists (
    select 1
    from public.dm_blocks b
    where (b.blocker_user_id = v_recipient and b.blocked_user_id = new.sender_id)
       or (b.blocker_user_id = new.sender_id and b.blocked_user_id = v_recipient)
  ) then
    return new;
  end if;

  if coalesce(
    (select np.messages from public.notification_preferences np where np.user_id = v_recipient),
    true
  ) is false then
    return new;
  end if;

  -- Pedido antigo (conversa fora do contexto service_request): a primeira
  -- resposta do prestador já é avisada por send_conversation_message como
  -- service_request. Repete a escolha (aberto mais recente, depois o mais
  -- recente) e a condição de lá para não duplicar. Depois da transição, as
  -- mensagens seguintes voltam a avisar por aqui.
  select r.status, r.provider_user_id
    into v_service_request_status, v_service_request_sender
    from public.service_requests r
   where r.conversation_id = new.conversation_id
   order by (r.status = 'open') desc, r.created_at desc
   limit 1;
  if found
     and v_service_request_status = 'open'
     and v_service_request_sender = new.sender_id then
    return new;
  end if;

  -- Envios simultâneos: a checagem de aviso não lido e a inserção ficam sob o
  -- mesmo lock transacional por conversa e destinatário.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'dm_message_notice:' || new.conversation_id::text || ':' || v_recipient::text,
      0
    )
  );

  -- Um aviso não lido por conversa: lido, a próxima mensagem pode avisar de novo.
  if exists (
    select 1
    from public.notifications n
    where n.recipient_user_id = v_recipient
      and n.type = 'direct_message'
      and n.target_type = 'conversation'
      and n.target_id = new.conversation_id
      and n.read_at is null
  ) then
    return new;
  end if;

  insert into public.notifications
    (recipient_user_id, actor_user_id, type, action, target_type, target_id)
  values
    (v_recipient, new.sender_id, 'direct_message', 'message', 'conversation', new.conversation_id);

  return new;
end;
$$;

revoke all on function private.notify_dm_message_recipient() from public, anon, authenticated, service_role;
