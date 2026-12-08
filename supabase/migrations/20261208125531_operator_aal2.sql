-- PAINEL-001: RLS exige o segundo fator; RPC de servico permanece restrita.
create or replace function private.is_operator()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
    and exists (
      select 1 from public.operators
      where auth_user_id = (select auth.uid()) and revoked_at is null
    );
$$;

revoke all on function private.is_operator() from public, anon;
grant execute on function private.is_operator() to authenticated;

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
  v_reply text := btrim(coalesce(p_reply, ''));
  v_row public.support_tickets%rowtype;
  v_email text;
begin
  if v_operator is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  -- O gate vem antes de qualquer leitura: quem não é operador não descobre nem
  -- se o chamado existe.
  if not private.is_operator() then
    raise exception 'only operators answer support tickets' using errcode = '42501';
  end if;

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

  update public.support_tickets
     set reply = v_reply,
         status = 'answered',
         answered_at = now(),
         answered_by = v_operator
   where id = p_ticket_id
   returning * into v_row;

  -- Aviso no app para o dono. O ator é NULO de propósito: a identidade de quem
  -- responde é da operação e não vira dado visível (mesma regra de
  -- report_resolved em deep-links.ts).
  insert into public.notifications (
    recipient_user_id, actor_user_id, type, action, target_type, target_id
  ) values (
    v_row.user_id, null, 'support_answered', 'answered', 'support_ticket', v_row.id
  );

  -- E-mail na fila que já existe. O endereço é o do chamado: é para lá que a
  -- pessoa pediu a resposta, mesmo que tenha trocado o e-mail da conta depois.
  select u.email into v_email
  from auth.users u
  where u.id = v_row.user_id;

  if v_email is not null and btrim(v_email) <> '' then
    insert into public.outbox (recipient, channel, type, payload)
    values (
      btrim(v_email),
      'email',
      'support_answered',
      jsonb_build_object('ticket_id', v_row.id, 'topic', v_row.topic, 'reply', v_row.reply)
    );
  end if;

  return v_row;
end;
$$;
