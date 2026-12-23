-- Aviso de mensagem direta nos contextos que ainda não avisavam.
--
-- Hoje só dois caminhos avisam:
--   * o gatilho de 20260911051230 avisa `event_question` (action `question`);
--   * send_conversation_message avisa a primeira resposta do prestador em
--     `service_request` (tipo `service_request`, ADR-20260922), e só essa.
-- Conversa de anúncio (`listing`) e os demais contextos (provider, shared_group,
-- shared_event, recommendation_thread, accepted_family) ficavam em silêncio.
--
-- Esta migration acrescenta um gatilho em `dm_messages` que avisa o outro
-- participante com `direct_message` / `message` / `conversation`. Não mexe nos
-- dois caminhos existentes: `event_question` e `service_request` ficam de fora
-- para não duplicar aviso (e, no pedido, o ADR-20260922 quer só a primeira
-- resposta). Regras do aviso:
--   * sem auto-aviso;
--   * respeita `notification_preferences.messages`;
--   * bloqueio entre as contas (qualquer sentido) corta o aviso;
--   * conta suspensa ou com exclusão pedida não recebe;
--   * no máximo um aviso não lido por conversa;
--   * sem texto da mensagem e sem Força/OM: só ids e o tipo fixo.

create function private.notify_dm_message_recipient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation public.dm_conversations%rowtype;
  v_recipient uuid;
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

create trigger notify_dm_message_recipient_trigger
after insert on public.dm_messages
for each row
execute function private.notify_dm_message_recipient();
