-- Ajuda pelo app e chamado sem conta (decisão do dono, 23/12/2026).
--
-- Leia junto de 20261022130516 (tabela), 20261022130521 (abrir/responder),
-- 20261022130524 (purga da conta) e 20261208125531 (operador com aal2).
-- Esta migration estende; não reescreve o histórico.
--
-- Resumo:
--   * a pessoa com conta continua abrindo pelo app; a conta sem e-mail passa a
--     abrir também (email vira nulo);
--   * quem não tem conta abre por função própria, só de service_role, com
--     contato (e-mail ou telefone com DDD) validado aqui e teto por contato;
--   * as duas aberturas aceitam chave de envio (uuid) para repetir o envio sem
--     duplicar o chamado;
--   * responder continua exclusivo da operação (aal2), agora avisando a conta
--     no app e pondo e-mail na fila só quando há endereço; quem deixou telefone
--     fica só com a resposta gravada para a operação mandar por fora;
--   * o painel lê e responde por funções autorizadas só para operador, sem
--     expor CPF, Força ou OM.

-- ── 1. Contato normalizado (validação e trava) ──────────────────────────────

-- Acha um CPF com dígitos verificadores válidos no texto, com a mesma regra de
-- `detectCpf` do domínio: 11 dígitos seguidos ou separados por ponto, espaço ou
-- traço. O contato (telefone ou e-mail) não pode carregar um CPF.
create function private.contains_cpf(p_text text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_match record;
  v_digits text;
  v_sum integer;
  v_i integer;
  v_digit integer;
begin
  if p_text is null then
    return false;
  end if;

  for v_match in
    select regexp_matches(
      p_text,
      '\m([0-9]{3})[[:space:].-]?([0-9]{3})[[:space:].-]?([0-9]{3})[-.[:space:]]?([0-9]{2})\M',
      'g'
    ) as grupos
  loop
    v_digits := v_match.grupos[1] || v_match.grupos[2] || v_match.grupos[3] || v_match.grupos[4];
    if v_digits <> repeat(substr(v_digits, 1, 1), 11) then
      v_sum := 0;
      for v_i in 1..9 loop
        v_sum := v_sum + substr(v_digits, v_i, 1)::integer * (11 - v_i);
      end loop;
      v_digit := v_sum % 11;
      v_digit := case when v_digit < 2 then 0 else 11 - v_digit end;

      if v_digit = substr(v_digits, 10, 1)::integer then
        v_sum := 0;
        for v_i in 1..10 loop
          v_sum := v_sum + substr(v_digits, v_i, 1)::integer * (12 - v_i);
        end loop;
        v_digit := v_sum % 11;
        v_digit := case when v_digit < 2 then 0 else 11 - v_digit end;

        if v_digit = substr(v_digits, 11, 1)::integer then
          return true;
        end if;
      end if;
    end if;
  end loop;

  return false;
end;
$$;

revoke all on function private.contains_cpf(text) from public, anon, authenticated;
grant execute on function private.contains_cpf(text) to service_role;

-- E-mail: a mesma regra que o adaptador do outbox consegue enviar (parte local
-- 64, domínio com rótulos de até 63 e sem hífen nas pontas, só ASCII), em
-- minúsculas. Telefone: só dígitos, espaços e os sinais usuais; 10 ou 11
-- dígitos (DDD + número), com o 55 do país aceito na frente (12 ou 13 dígitos).
-- Qualquer CPF reconhecido por `private.contains_cpf` é recusado, inclusive
-- dentro do e-mail. Devolve null quando não é um nem outro.
create function private.support_contact_normalized(p_contact text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when c is null or char_length(c) < 3 or char_length(c) > 90 then null
    when private.contains_cpf(c) then null
    when c ~ '^[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+)*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])$'
      and char_length(split_part(c, '@', 1)) <= 64 then lower(c)
    when c ~ '^[0-9()+[:space:]-]+$' then
      case
        -- Fixo (2 a 5) ou celular (9). CPF já foi recusado acima.
        when d ~ '^55[1-9]{2}([2-5][0-9]{7}|9[0-9]{8})$' then substr(d, 3)
        when d ~ '^[1-9]{2}([2-5][0-9]{7}|9[0-9]{8})$' then d
        else null
      end
    else null
  end
  from (
    select btrim(coalesce(p_contact, '')) as c,
           regexp_replace(coalesce(p_contact, ''), '[^0-9]', '', 'g') as d
  ) normalized;
$$;

revoke all on function private.support_contact_normalized(text) from public, anon, authenticated;
grant execute on function private.support_contact_normalized(text) to service_role;

-- ── 2. Tabela: chamado sem conta e chave de envio ───────────────────────────

alter table public.support_tickets
  alter column user_id drop not null,
  alter column email drop not null,
  alter column body drop not null,
  add column contact text,
  add column request_key uuid;

alter table public.support_tickets
  add constraint support_tickets_contact_length_check
    check (contact is null or char_length(contact) between 3 and 90),
  -- Conta: sem contato, texto presente. Visitante: sem e-mail, contato e texto.
  -- A retenção zera contato e texto juntos (90 dias depois de respondido, ou
  -- 180 dias sem resposta); a linha continua coerente pelo terceiro ramo.
  add constraint support_tickets_identity_check
    check (
      (user_id is not null and contact is null and body is not null)
      or (user_id is null and email is null and contact is not null and body is not null)
      or (user_id is null and email is null and contact is null and body is null)
    );

-- A mesma chave devolve o mesmo id para a mesma pessoa ou o mesmo contato;
-- para outro dono, a chave não encontra o chamado alheio e nasce um novo.
create unique index support_tickets_user_request_key_idx
  on public.support_tickets (user_id, request_key)
  where user_id is not null and request_key is not null;

create unique index support_tickets_contact_request_key_idx
  on public.support_tickets (private.support_contact_normalized(contact), request_key)
  where user_id is null and contact is not null and request_key is not null;

-- O painel ordena abertos primeiro e mais antigos antes.
create index support_tickets_queue_idx
  on public.support_tickets ((case when status = 'open' then 0 else 1 end), created_at, id);

-- ── 3. Abrir com conta (agora com chave de envio) ───────────────────────────

-- A assinatura antiga (dois argumentos) sai para a nova (três, com padrão) ser
-- a única: duas sobrecargas deixariam a chamada de dois argumentos ambígua.
drop function public.open_support_ticket(public.support_ticket_topic, text);

create function public.open_support_ticket(
  p_topic public.support_ticket_topic,
  p_body text,
  p_request_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_email text;
  v_open integer;
  v_recent integer;
  v_row public.support_tickets%rowtype;
begin
  if v_user is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  if p_topic is null then
    raise exception 'support ticket topic is required' using errcode = '22023';
  end if;

  if char_length(v_body) not between 10 and 1000 then
    raise exception 'invalid support ticket body' using errcode = '22023';
  end if;

  -- Conta sem e-mail também pede ajuda: a resposta chega nos avisos do app.
  select nullif(btrim(coalesce(u.email, '')), '') into v_email
  from auth.users u
  where u.id = v_user;

  -- Serializa as aberturas da mesma pessoa: sem isso, duas chamadas simultâneas
  -- contam o mesmo total e as duas passam pelo limite.
  perform pg_advisory_xact_lock(hashtextextended('support_ticket:' || v_user::text, 0));

  if p_request_key is not null then
    select * into v_row
    from public.support_tickets
    where user_id = v_user and request_key = p_request_key;
    if found then
      return v_row.id;
    end if;
  end if;

  select count(*) into v_open
  from public.support_tickets
  where user_id = v_user and status = 'open';

  if v_open >= 5 then
    raise exception 'maximum 5 open support tickets per person' using errcode = '54000';
  end if;

  select count(*) into v_recent
  from public.support_tickets
  where user_id = v_user
    and created_at > now() - interval '24 hours';

  if v_recent >= 10 then
    raise exception 'maximum 10 support tickets per person in 24 hours' using errcode = '54000';
  end if;

  insert into public.support_tickets (user_id, email, topic, body, request_key)
  values (v_user, v_email, p_topic, v_body, p_request_key)
  returning * into v_row;

  return v_row.id;
end;
$$;

revoke all on function public.open_support_ticket(public.support_ticket_topic, text, uuid)
  from public, anon, authenticated;
grant execute on function public.open_support_ticket(public.support_ticket_topic, text, uuid)
  to authenticated;

-- ── 4. Abrir sem conta (só service_role) ────────────────────────────────────

create function public.open_anonymous_support_ticket(
  p_topic public.support_ticket_topic,
  p_body text,
  p_contact text,
  p_request_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_contact text := btrim(coalesce(p_contact, ''));
  v_norm text;
  v_open integer;
  v_recent integer;
  v_row public.support_tickets%rowtype;
begin
  if p_topic is null then
    raise exception 'support ticket topic is required' using errcode = '22023';
  end if;

  if char_length(v_body) not between 10 and 1000 then
    raise exception 'invalid support ticket body' using errcode = '22023';
  end if;

  v_norm := private.support_contact_normalized(v_contact);
  if v_norm is null then
    raise exception 'invalid support contact' using errcode = '22023';
  end if;

  -- Trava pelo contato normalizado: as duas aberturas e o teto do mesmo
  -- contato ficam em fila, mesmo com e-mail em maiúsculas ou telefone com
  -- espaços diferentes.
  perform pg_advisory_xact_lock(hashtextextended('support_guest:' || v_norm, 0));

  if p_request_key is not null then
    select * into v_row
    from public.support_tickets
    where user_id is null
      and request_key = p_request_key
      and private.support_contact_normalized(contact) = v_norm;
    if found then
      return v_row.id;
    end if;
  end if;

  select count(*) into v_open
  from public.support_tickets
  where user_id is null
    and status = 'open'
    and private.support_contact_normalized(contact) = v_norm;

  if v_open >= 3 then
    raise exception 'maximum 3 open support tickets per contact' using errcode = '54000';
  end if;

  select count(*) into v_recent
  from public.support_tickets
  where user_id is null
    and created_at > now() - interval '24 hours'
    and private.support_contact_normalized(contact) = v_norm;

  if v_recent >= 5 then
    raise exception 'maximum 5 support tickets per contact in 24 hours' using errcode = '54000';
  end if;

  insert into public.support_tickets (user_id, email, contact, topic, body, request_key)
  values (null, null, v_contact, p_topic, v_body, p_request_key)
  returning * into v_row;

  return v_row.id;
end;
$$;

revoke all on function public.open_anonymous_support_ticket(
  public.support_ticket_topic, text, text, uuid
) from public, anon, authenticated;

grant execute on function public.open_anonymous_support_ticket(
  public.support_ticket_topic, text, text, uuid
) to service_role;

-- ── 5. Responder: conta no app, visitante conforme o contato ────────────────

create function private.answer_support_ticket_core(
  p_operator uuid,
  p_ticket_id uuid,
  p_reply text
)
returns public.support_tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reply text := btrim(coalesce(p_reply, ''));
  v_row public.support_tickets%rowtype;
  v_email text;
  v_norm text;
begin
  if char_length(v_reply) < 1 then
    raise exception 'support ticket reply is required' using errcode = '22023';
  end if;

  if char_length(v_reply) > 4000 then
    raise exception 'support ticket reply is too long' using errcode = '22023';
  end if;

  select * into v_row
  from public.support_tickets
  where id = p_ticket_id
  for update;

  if not found then
    raise exception 'support ticket not found' using errcode = 'P0002';
  end if;

  if v_row.status = 'answered' then
    raise exception 'support ticket already answered' using errcode = '55000';
  end if;

  -- Chamado sem conta que perdeu contato e texto pela retenção não se responde mais.
  if v_row.body is null then
    raise exception 'support ticket data was purged' using errcode = 'P0005';
  end if;

  update public.support_tickets
     set reply = v_reply,
         status = 'answered',
         answered_at = now(),
         answered_by = p_operator
   where id = p_ticket_id
   returning * into v_row;

  if v_row.user_id is not null then
    -- Aviso no app para o dono, sem expor quem respondeu.
    insert into public.notifications (
      recipient_user_id, actor_user_id, type, action, target_type, target_id
    ) values (
      v_row.user_id, null, 'support_answered', 'answered', 'support_ticket', v_row.id
    );

    -- E-mail na fila só se a conta tiver endereço. O endereço é o da conta no
    -- momento da resposta, como antes.
    select nullif(btrim(coalesce(u.email, '')), '') into v_email
    from auth.users u
    where u.id = v_row.user_id;

    if v_email is not null then
      insert into public.outbox (recipient, channel, type, payload)
      values (
        v_email,
        'email',
        'support_answered',
        jsonb_build_object(
          'ticket_id', v_row.id,
          'topic', v_row.topic,
          'reply', v_row.reply,
          'has_account', true
        )
      );
    end if;
  else
    -- Sem conta: e-mail vai para a fila; telefone só grava a resposta, para a
    -- operação mandar por fora (o contato não é endereço de envio).
    v_norm := private.support_contact_normalized(v_row.contact);
    if v_norm is not null and position('@' in v_norm) > 0 then
      insert into public.outbox (recipient, channel, type, payload)
      values (
        v_norm,
        'email',
        'support_answered',
        jsonb_build_object(
          'ticket_id', v_row.id,
          'topic', v_row.topic,
          'reply', v_row.reply,
          'has_account', false
        )
      );
    end if;
  end if;

  insert into public.operator_actions (actor_id, action, target_type, target_id)
  values (p_operator, 'support_ticket_answered', 'support_ticket', v_row.id);

  return v_row;
end;
$$;

revoke all on function private.answer_support_ticket_core(uuid, uuid, text)
  from public, anon, authenticated;

-- Caminho da sessão da operação (aal2): mantém a assinatura e o grant antigos.
create or replace function public.answer_support_ticket(
  p_ticket_id uuid,
  p_reply text
)
returns public.support_tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_operator uuid := (select auth.uid());
begin
  if v_operator is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  -- O gate vem antes de qualquer leitura: quem não é operador não descobre nem
  -- se o chamado existe.
  if not private.is_operator() then
    raise exception 'only operators answer support tickets' using errcode = '42501';
  end if;

  return private.answer_support_ticket_core(v_operator, p_ticket_id, p_reply);
end;
$$;

revoke all on function public.answer_support_ticket(uuid, text)
  from public, anon;

grant execute on function public.answer_support_ticket(uuid, text)
  to authenticated;

-- Caminho do painel: o servidor resolve o operador (com aal2) e o banco
-- reconfere o vínculo de operador pelo id, como nas outras filas.
create function public.operator_answer_support_ticket(
  p_operator_id uuid,
  p_ticket_id uuid,
  p_reply text
)
returns public.support_tickets
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.is_current_user_operator(p_operator_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;

  return private.answer_support_ticket_core(p_operator_id, p_ticket_id, p_reply);
end;
$$;

revoke all on function public.operator_answer_support_ticket(uuid, uuid, text)
  from public, anon, authenticated, service_role;

grant execute on function public.operator_answer_support_ticket(uuid, uuid, text)
  to service_role;

-- ── 6. Leitura do painel (só operador, abertos primeiro e mais antigos antes) ─

create function public.operator_list_support_tickets(
  p_operator_id uuid,
  p_after_status public.support_ticket_status default null,
  p_after_created_at timestamptz default null,
  p_after_id uuid default null,
  p_limit integer default 25
)
returns table (
  id uuid,
  topic public.support_ticket_topic,
  body_start text,
  status public.support_ticket_status,
  created_at timestamptz,
  contact text,
  has_account boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := coalesce(p_limit, 25);
begin
  if not coalesce(public.is_current_user_operator(p_operator_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;

  if v_limit < 1 or v_limit > 50 then
    raise exception 'invalid page size' using errcode = '22023';
  end if;

  if (p_after_created_at is null) <> (p_after_id is null)
     or (p_after_created_at is null) <> (p_after_status is null) then
    raise exception 'incomplete cursor' using errcode = '22023';
  end if;

  return query
    select
      t.id,
      t.topic,
      left(coalesce(t.body, ''), 160),
      t.status,
      t.created_at,
      case when t.user_id is null then t.contact else null end,
      t.user_id is not null
    from public.support_tickets t
    where p_after_created_at is null
       or (
         (case when t.status = 'open' then 0 else 1 end)
           > (case when p_after_status = 'open' then 0 else 1 end)
         or (
           (case when t.status = 'open' then 0 else 1 end)
             = (case when p_after_status = 'open' then 0 else 1 end)
           and (t.created_at, t.id) > (p_after_created_at, p_after_id)
         )
       )
    order by
      (case when t.status = 'open' then 0 else 1 end),
      t.created_at,
      t.id
    limit v_limit + 1;
end;
$$;

revoke all on function public.operator_list_support_tickets(
  uuid, public.support_ticket_status, timestamptz, uuid, integer
) from public, anon, authenticated, service_role;

grant execute on function public.operator_list_support_tickets(
  uuid, public.support_ticket_status, timestamptz, uuid, integer
) to service_role;

create function public.operator_read_support_ticket(
  p_operator_id uuid,
  p_ticket_id uuid
)
returns table (
  id uuid,
  topic public.support_ticket_topic,
  body text,
  status public.support_ticket_status,
  created_at timestamptz,
  answered_at timestamptz,
  reply text,
  contact text,
  has_account boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.is_current_user_operator(p_operator_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;

  return query
    select
      t.id,
      t.topic,
      t.body,
      t.status,
      t.created_at,
      t.answered_at,
      t.reply,
      case when t.user_id is null then t.contact else null end,
      t.user_id is not null
    from public.support_tickets t
    where t.id = p_ticket_id;
end;
$$;

revoke all on function public.operator_read_support_ticket(uuid, uuid)
  from public, anon, authenticated, service_role;

grant execute on function public.operator_read_support_ticket(uuid, uuid)
  to service_role;
