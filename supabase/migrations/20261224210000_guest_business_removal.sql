-- Pedido público de remoção: o dono de um negócio, sem conta, informa o nome e o
-- telefone. Entra na MESMA fila de pedidos, sem vínculo com ficha: o envio não
-- consulta o cadastro, então a resposta nunca revela se o telefone existe.
-- Nada é removido no envio; a equipe confirma pelo telefone antes de decidir.

alter table public.provider_claim_or_removal_requests
  alter column provider_id drop not null,
  add column business_name text check (business_name is null or char_length(business_name) between 2 and 120),
  add column business_phone text check (business_phone is null or business_phone ~ '^\+55[0-9]{10,11}$'),
  add constraint provider_claim_or_removal_requests_guest_check check (
    provider_id is not null
    or (action = 'remove' and requester_contact is null
        and (status = 'resolved' or (business_name is not null and business_phone is not null)))
  );

-- Um pedido aberto por telefone: repetir o envio não enche a fila.
create unique index provider_removal_guest_open_phone_idx
  on public.provider_claim_or_removal_requests (business_phone)
  where provider_id is null and status <> 'resolved';

create function public.submit_guest_business_removal(p_business_name text, p_phone text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_business_name is null or char_length(p_business_name) not between 2 and 120
     or p_phone is null or p_phone !~ '^\+55[0-9]{10,11}$'
     or (p_note is not null and char_length(p_note) > 500) then
    raise exception 'invalid removal request' using errcode = '22023';
  end if;
  insert into public.provider_claim_or_removal_requests (action, business_name, business_phone, note)
    values ('remove', p_business_name, p_phone, p_note)
    on conflict (business_phone) where provider_id is null and status <> 'resolved' do nothing;
end $$;
revoke all on function public.submit_guest_business_removal(text, text, text) from public, anon, authenticated;
grant execute on function public.submit_guest_business_removal(text, text, text) to service_role;

-- A decisão existente, com o ramo do pedido sem conta antes do ramo por ficha.
alter function public.decide_provider_business_request(uuid, uuid, text) set schema private;
alter function private.decide_provider_business_request(uuid, uuid, text)
  rename to decide_listed_business_request;
revoke all on function private.decide_listed_business_request(uuid, uuid, text)
  from public, anon, authenticated, service_role;

create function public.decide_provider_business_request(
  p_operator_user_id uuid,
  p_request_id uuid,
  p_decision text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_request public.provider_claim_or_removal_requests%rowtype;
  v_provider_id uuid;
  v_log_action text;
begin
  if not coalesce(public.is_current_user_operator(p_operator_user_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('remove', 'verify', 'close') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('cold-start-provider-import', 0)
  );
  select * into v_request from public.provider_claim_or_removal_requests
    where id = p_request_id for update;
  if not found then return false; end if;
  if v_request.provider_id is not null then
    return private.decide_listed_business_request(p_operator_user_id, p_request_id, p_decision);
  end if;

  v_log_action := case p_decision
    when 'remove' then 'provider_business_request_removed'
    when 'close' then 'provider_business_request_closed'
  end;
  if v_log_action is null then return false; end if;
  if v_request.status = 'resolved' then
    return exists (select 1 from public.operator_actions
      where target_type = 'provider_business_request' and target_id = p_request_id
        and action = v_log_action);
  end if;

  if p_decision = 'remove' then
    -- Barreira da carga e das sugestões, mesmo que o negócio ainda não exista.
    insert into private.cold_start_suppressed_phones (phone_hash)
      values (extensions.digest(private.cold_start_canonical_phone(v_request.business_phone), 'sha256'))
      on conflict do nothing;
    -- Fichas sem titular com este telefone saem; ficha com conta não é tocada.
    for v_provider_id in
      select id from public.provider_profiles
       where not is_deleted and owner_user_id is null
         and listing_source in ('seed_whatsapp', 'seed_directory', 'member_suggestion')
         and v_request.business_phone in (
           private.cold_start_canonical_phone(contact_phone),
           private.cold_start_canonical_phone(secondary_phone))
    loop
      perform public.remove_cold_start_provider(v_provider_id);
    end loop;
    update private.provider_suggestions set phone = null, photo_path = null
      where decided_at is null and phone = v_request.business_phone;
  end if;

  update public.provider_claim_or_removal_requests
    set status = 'resolved', business_name = null, business_phone = null, note = null
    where id = p_request_id;
  insert into public.operator_actions(actor_id, action, target_type, target_id)
    values (p_operator_user_id, v_log_action, 'provider_business_request', p_request_id);
  return true;
end $$;
revoke all on function public.decide_provider_business_request(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.decide_provider_business_request(uuid, uuid, text)
  to service_role;
