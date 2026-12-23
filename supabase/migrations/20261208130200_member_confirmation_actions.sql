create or replace function public.open_conversation(p_other_user_id uuid, p_context_type dm_context_type, p_context_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_a uuid;
  v_b uuid;
  v_id uuid;
begin
  if v_me is null or v_me = p_other_user_id then
    raise exception 'invalid conversation' using errcode = '22023';
  end if;

  -- Quem está saindo também não abre conversa: a sessão morreu, mas um access
  -- token ainda aceito pelo Data API não pode virar conversa nova.
  if private.account_deletion_requested(v_me) then
    raise exception 'account unavailable' using errcode = '42501';
  end if;

  if private.account_deletion_requested(p_other_user_id) then
    raise exception 'recipient unavailable' using errcode = '42501';
  end if;

  -- ADR-20260922-conversa-por-pedido: conversa de pedido so nasce com o pedido,
  -- em create_service_request. Aqui ela nunca e aberta nem reaproveitada.
  if p_context_type = 'service_request' then
    raise exception 'service request conversations are created with the request'
      using errcode = '42501';
  end if;

  if not private.dm_context_valid(v_me, p_other_user_id, p_context_type, p_context_id) then
    raise exception 'no valid context between these users' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.dm_blocks
    where (blocker_user_id = v_me and blocked_user_id = p_other_user_id)
       or (blocker_user_id = p_other_user_id and blocked_user_id = v_me)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  -- A ordenação é aqui, e só aqui. O cliente nunca escolhe quem é A.
  v_a := least(v_me, p_other_user_id);
  v_b := greatest(v_me, p_other_user_id);

  -- O "do update" não muda nada: é o idioma para conseguir RETURNING quando a
  -- linha já existe. Reabrir conversa é devolver a mesma, não criar outra.
  if not private.has_level_two() then
    raise exception 'level_two_required' using errcode = '42501';
  end if;

  insert into public.dm_conversations (participant_a, participant_b, context_type, context_id)
  values (v_a, v_b, p_context_type, p_context_id)
  on conflict (participant_a, participant_b) where context_type <> 'service_request'
  do update set participant_a = excluded.participant_a
  returning id into v_id;

  return v_id;
end;
$function$;

create or replace function public.open_event_question(p_event_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_organizer uuid;
  v_a uuid;
  v_b uuid;
  v_existing public.dm_conversations%rowtype;
  v_id uuid;
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;

  select e.organizer_id into v_organizer
  from public.events e
  where e.id = p_event_id;

  if v_organizer is null then
    raise exception 'event not found' using errcode = '42501';
  end if;

  if v_organizer = v_me then
    raise exception 'organizer cannot ask about own event' using errcode = '42501';
  end if;

  -- Quem pergunta precisa enxergar o evento; a mesma regua da policy de leitura.
  if not private.can_access_event(p_event_id) then
    raise exception 'cannot access event' using errcode = '42501';
  end if;

  -- Bloqueio vale nos dois sentidos, inclusive para abrir conversa nova.
  if exists (
    select 1
    from public.dm_blocks
    where (blocker_user_id = v_me and blocked_user_id = v_organizer)
       or (blocker_user_id = v_organizer and blocked_user_id = v_me)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  -- A ordenacao e do servidor, e so dele - o cliente nunca escolhe quem e A.
  v_a := least(v_me, v_organizer);
  v_b := greatest(v_me, v_organizer);

  if not private.has_level_two() then
    raise exception 'level_two_required' using errcode = '42501';
  end if;

  -- Conversas de pedido nao contam: o par pode ter varias, uma por pedido.
  select * into v_existing
  from public.dm_conversations c
  where c.participant_a = v_a
    and c.participant_b = v_b
    and c.context_type <> 'service_request';

  if found then
    if v_existing.context_type = 'event_question' and v_existing.context_id = p_event_id then
      return v_existing.id;
    end if;
    raise exception 'pair already has a conversation with another context'
      using errcode = '42501';
  end if;

  insert into public.dm_conversations (participant_a, participant_b, context_type, context_id)
  values (v_a, v_b, 'event_question', p_event_id)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.create_service_request(
  p_provider_id uuid,
  p_description text,
  p_when_text text default null,
  p_idempotency_key text default null,
  p_cep text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_region text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_provider_user uuid;
  v_category public.provider_category;
  v_key text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  v_cep text := nullif(btrim(coalesce(p_cep, '')), '');
  v_latitude double precision;
  v_longitude double precision;
  v_region text;
  v_existing uuid;
  v_open_count integer;
  v_a uuid;
  v_b uuid;
  v_conv uuid;
  v_id uuid;
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;

  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;

  if p_description is null or btrim(p_description) = '' then
    raise exception 'description required' using errcode = '22023';
  end if;
  if char_length(btrim(p_description)) > 500 then
    raise exception 'description too long' using errcode = '22023';
  end if;
  if p_when_text is not null and char_length(btrim(p_when_text)) > 120 then
    raise exception 'when too long' using errcode = '22023';
  end if;

  -- O CEP é a ÚNICA entrada de localização. O chamador do servidor já manda os
  -- oito dígitos, mas o RPC não confia em forma que ele mesmo não checou.
  if v_cep is not null then
    v_cep := pg_catalog.regexp_replace(v_cep, '[^0-9]', '', 'g');
    if v_cep !~ '^[0-9]{8}$' then
      raise exception 'invalid cep' using errcode = '22023';
    end if;
  end if;

  -- SEC-013/F4: coordenada e bairro saem do cache do CEP — o prestador tem de
  -- ver o bairro real da solicitante, não o que ela digitou. CEP fora do cache
  -- (ou sem CEP) deixa o pedido sem ponto e sem bairro: a distância é um extra,
  -- e um bairro inventado é pior do que bairro nenhum.
  if v_cep is not null then
    select g.latitude, g.longitude, g.neighborhood
      into v_latitude, v_longitude, v_region
      from public.cep_geocodes g
     where g.cep = v_cep;
  end if;

  -- A coluna `region` proíbe CEP no lugar do bairro (CHECK de 20261022120200) e
  -- o texto vem da fonte: um bairro que parece CEP vira ausência de bairro, não
  -- erro de criação do pedido.
  v_region := nullif(btrim(v_region), '');
  if v_region is not null and private.is_cep_like(v_region) then
    v_region := null;
  end if;

  select pp.owner_user_id, pp.category
    into v_provider_user, v_category
    from public.provider_profiles pp
   where pp.id = p_provider_id
     and pp.is_deleted = false;

  if v_provider_user is null then
    raise exception 'provider not found' using errcode = 'P0002';
  end if;

  if v_provider_user = v_me then
    raise exception 'cannot request from the own profile' using errcode = '42501';
  end if;

  if not private.can_see_provider(p_provider_id) then
    raise exception 'provider not visible' using errcode = '42501';
  end if;

  -- ADR-20260922-conversa-por-pedido: os bloqueios valem para as duas conversas
  -- e cada pedido abre uma conversa nova (as mesmas regras de open_conversation).
  -- O lado da solicitante é o veto de cima; o do prestador continua aqui.
  if private.account_deletion_requested(v_provider_user) then
    raise exception 'recipient unavailable' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.dm_blocks
    where (blocker_user_id = v_me and blocked_user_id = v_provider_user)
       or (blocker_user_id = v_provider_user and blocked_user_id = v_me)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  -- A idempotência vem ANTES do teto: reenviar o mesmo pedido devolve o pedido
  -- que já existe, e não pode virar recusa por ocupar a quinta vaga ele mesmo.
  if not private.has_level_two() then
    raise exception 'level_two_required' using errcode = '42501';
  end if;

  if v_key is not null then
    select r.id into v_existing
      from public.service_requests r
     where r.requester_user_id = v_me
       and r.idempotency_key = v_key;
    if v_existing is not null then
      return v_existing;
    end if;
  end if;

  -- ADR-20260923-teto-de-pedidos-por-par: cinco em aberto por par, com o lock
  -- do par (não do prestador nem da pessoa) contra dois envios simultâneos.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_me::text || ':' || v_provider_user::text, 0)
  );

  select count(*)::integer
    into v_open_count
    from public.service_requests r
   where r.requester_user_id = v_me
     and r.provider_user_id = v_provider_user
     and r.status in ('open', 'in_conversation');

  if v_open_count >= 5 then
    raise exception 'maximum 5 open service requests per requester and provider'
      using errcode = '54000';
  end if;

  -- A ordenação do par é do servidor e a conversa nasce com contexto fixo.
  v_a := least(v_me, v_provider_user);
  v_b := greatest(v_me, v_provider_user);

  -- ADR-20260922-conversa-por-pedido: cada pedido nasce com a sua conversa, de
  -- contexto service_request e context_id = id do pedido.
  v_id := gen_random_uuid();

  insert into public.dm_conversations (participant_a, participant_b, context_type, context_id)
  values (v_a, v_b, 'service_request', v_id)
  returning id into v_conv;

  insert into public.service_requests (
    id,
    requester_user_id,
    provider_id,
    provider_user_id,
    category,
    description,
    when_text,
    conversation_id,
    idempotency_key,
    cep,
    latitude,
    longitude,
    region
  )
  values (
    v_id,
    v_me,
    p_provider_id,
    v_provider_user,
    v_category,
    btrim(p_description),
    nullif(btrim(coalesce(p_when_text, '')), ''),
    v_conv,
    v_key,
    v_cep,
    v_latitude,
    v_longitude,
    v_region
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.send_conversation_message(p_conversation_id uuid, p_content text, p_client_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_content text := btrim(coalesce(p_content, ''));
  v_key text := nullif(btrim(coalesce(p_client_key, '')), '');
  v_conv public.dm_conversations%rowtype;
  v_msg public.dm_messages%rowtype;
  v_other uuid;
  v_status public.service_request_status;
  v_provider uuid;
  v_request_id uuid;
begin
  if v_me is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if v_content = '' then
    raise exception 'message required' using errcode = '22023';
  end if;
  if char_length(v_content) > 2000 then
    raise exception 'message too long' using errcode = '22023';
  end if;

  select * into v_conv from public.dm_conversations where id = p_conversation_id;
  if not found then
    raise exception 'conversation not found' using errcode = '42501';
  end if;
  if v_me <> v_conv.participant_a and v_me <> v_conv.participant_b then
    raise exception 'not a participant' using errcode = '42501';
  end if;

  if private.account_deletion_requested(v_me) then
    raise exception 'account unavailable' using errcode = '42501';
  end if;

  v_other := case
    when v_conv.participant_a = v_me then v_conv.participant_b
    else v_conv.participant_a
  end;
  if private.account_deletion_requested(v_other) then
    raise exception 'recipient unavailable' using errcode = '42501';
  end if;

  if exists (
    select 1
      from public.dm_blocks b
     where (b.blocker_user_id = v_conv.participant_a
            and b.blocked_user_id = v_conv.participant_b)
        or (b.blocker_user_id = v_conv.participant_b
            and b.blocked_user_id = v_conv.participant_a)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  if not private.has_level_two() and not (
    private.is_provider_account(v_me) and (
      exists (select 1 from public.service_requests r where r.conversation_id = p_conversation_id and r.provider_user_id = v_me)
      or (v_conv.context_type = 'provider' and exists (
        select 1 from public.provider_profiles p where p.id = v_conv.context_id and p.owner_user_id = v_me
      ))
    )
  ) then
    raise exception 'level_two_required' using errcode = '42501';
  end if;

  -- Reenvio repetido devolve a linha ja gravada em vez de criar outra.
  if v_key is not null then
    select * into v_msg
      from public.dm_messages
     where conversation_id = p_conversation_id
       and sender_id = v_me
       and client_key = v_key;
    if found then
      return to_jsonb(v_msg);
    end if;
  end if;

  insert into public.dm_messages (conversation_id, sender_id, content, client_key)
  values (p_conversation_id, v_me, v_content, v_key)
  on conflict (conversation_id, sender_id, client_key) where client_key is not null
  do nothing
  returning * into v_msg;

  if v_msg.id is null then
    -- Corrida: outra transacao gravou a mesma chave primeiro.
    select * into v_msg
      from public.dm_messages
     where conversation_id = p_conversation_id
       and sender_id = v_me
       and client_key = v_key;
    return to_jsonb(v_msg);
  end if;

  -- A situacao muda na PRIMEIRA resposta do PRESTADOR, na mesma transacao em
  -- que a mensagem e gravada. Depois disso a coluna permanece. Enquanto o
  -- pedido nao esta encerrado, a mensagem tambem move a "ultima atualizacao"
  -- que a lista mostra.
  -- ADR-20260922-conversa-por-pedido: conversa nova tem UM pedido. Nos pedidos
  -- antigos, que dividem a conversa do par, a escolha deixa de ser qualquer uma:
  -- vale o pedido aberto mais recente, e depois o mais recente ainda ativo.
  select r.id, r.status, r.provider_user_id
    into v_request_id, v_status, v_provider
    from public.service_requests r
   where r.conversation_id = p_conversation_id
   order by (r.status = 'open') desc, r.created_at desc
   limit 1
   for update;
  if found then
    if v_status = 'open' and v_me = v_provider then
      update public.service_requests
         set status = 'in_conversation'
       where id = v_request_id;

      -- ADR-20260922-aviso-da-primeira-resposta: a primeira resposta do
      -- prestador avisa QUEM PEDIU, uma unica vez, na mesma transacao da
      -- transicao. Sem texto da mensagem e com ator nulo (o prestador nao tem
      -- perfil de membro); o nome exibido vem da ficha, pelo pedido. Honra
      -- notification_preferences.messages, como os avisos de mensagem.
      insert into public.notifications
        (recipient_user_id, actor_user_id, type, action, target_type, target_id)
      select r.requester_user_id, null, 'service_request', 'provider_first_reply',
             'service_request', r.id
        from public.service_requests r
       where r.id = v_request_id
         and coalesce(
           (select np.messages from public.notification_preferences np
             where np.user_id = r.requester_user_id),
           true
         );
    elsif v_status <> 'closed' and v_status <> 'cancelled' then
      update public.service_requests
         set updated_at = now()
       where id = v_request_id;
    end if;
  end if;

  return to_jsonb(v_msg);
end;
$function$;

create or replace function private.create_family_invitation(
  p_inviter_user_id uuid,
  p_token_digest bytea,
  p_invitee_email_digest bytea,
  p_invitee_email_hint text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_verified boolean;
  v_active_count integer;
  v_invitation_id uuid;
begin
  perform private.family_invite_send_gate(p_inviter_user_id);

  select status = 'verified'
  into v_verified
  from private.verification_outcomes
  where user_id = p_inviter_user_id;

  if v_verified is not true then
    raise exception 'only verified holders can create invitations';
  end if;

  select count(*)::integer
  into v_active_count
  from private.family_invitations
  where inviter_user_id = p_inviter_user_id
    and status = 'pending'
    and expires_at > now();

  if v_active_count >= 5 then
    raise exception 'maximum 5 active invitations per holder';
  end if;

  if private.access_level(p_inviter_user_id) <> 2 then
    raise exception 'level_two_required' using errcode = '42501';
  end if;

  insert into private.family_invitations (
    inviter_user_id,
    token_digest,
    invitee_email_digest,
    invitee_email_hint,
    expires_at
  )
  values (
    p_inviter_user_id,
    p_token_digest,
    p_invitee_email_digest,
    p_invitee_email_hint,
    now() + interval '7 days'
  )
  returning id into v_invitation_id;

  return v_invitation_id;
end;
$$;


create or replace function private.resend_family_invitation(
  p_invitation_id uuid,
  p_inviter_user_id uuid,
  p_token_digest bytea,
  p_invitee_email_digest bytea
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  perform 1 from private.family_invitations
   where id = p_invitation_id and inviter_user_id = p_inviter_user_id
     and status = 'pending' and invitee_email_digest = p_invitee_email_digest
   for update;
  if not found then
    raise exception 'invitation not found or not resendable';
  end if;
  if private.access_level(p_inviter_user_id) <> 2 then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  update private.family_invitations
     set token_digest = p_token_digest,
         expires_at = now() + interval '7 days'
   where id = p_invitation_id
     and inviter_user_id = p_inviter_user_id
     and status = 'pending'
     and invitee_email_digest = p_invitee_email_digest;

  get diagnostics v_updated = row_count;

  if v_updated = 0 then
    raise exception 'invitation not found or not resendable';
  end if;

  return p_invitation_id;
end;
$$;
