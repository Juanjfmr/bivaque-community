alter table public.provider_claim_or_removal_requests
  drop constraint provider_claim_or_removal_requests_status_check,
  add constraint provider_claim_or_removal_requests_status_check
    check (status in ('open', 'verifying', 'resolved'));

create index provider_claim_or_removal_requests_queue_idx
  on public.provider_claim_or_removal_requests(status, created_at, id);

-- O acesso de escrita da fila passa pela operação auditada.
revoke update on public.provider_claim_or_removal_requests from service_role;
revoke execute on function public.remove_cold_start_provider(uuid) from service_role;

create function public.decide_provider_business_request(
  p_operator_user_id uuid,
  p_request_id uuid,
  p_decision text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_request public.provider_claim_or_removal_requests%rowtype;
  v_provider public.provider_profiles%rowtype;
  v_log_action text;
  v_can_remove boolean;
  v_associated_request_ids uuid[];
begin
  if not coalesce(public.is_current_user_operator(p_operator_user_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('remove', 'verify', 'close') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;

  -- Mesma ordem usada pelo envio e pela remoção, que podem fechar a fila inteira.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('cold-start-provider-import', 0)
  );
  select * into v_request from public.provider_claim_or_removal_requests
    where id = p_request_id for update;
  if not found then return false; end if;
  select * into strict v_provider from public.provider_profiles
    where id = v_request.provider_id for update;
  v_can_remove := v_request.action = 'remove' and not v_provider.is_deleted
    and v_provider.owner_user_id is null
    and v_provider.listing_source in ('seed_whatsapp', 'seed_directory');

  if v_request.status = 'resolved' then
    -- Uma repetição devolve o resultado da mesma decisão, sem nova auditoria.
    return exists (
      select 1 from public.operator_actions
      where target_type = 'provider_business_request' and target_id = p_request_id
        and action = case p_decision
          when 'remove' then 'provider_business_request_removed'
          when 'verify' then 'provider_business_request_verifying'
          when 'close' then 'provider_business_request_closed'
        end
    );
  end if;

  if p_decision = 'remove' and v_request.status = 'open' and v_can_remove then
    select array_agg(id) into v_associated_request_ids
      from public.provider_claim_or_removal_requests
      where provider_id = v_provider.id and id <> p_request_id and status <> 'resolved';
    if not public.remove_cold_start_provider(v_provider.id) then return false; end if;

    insert into public.operator_actions(actor_id, action, target_type, target_id)
      select p_operator_user_id, 'provider_business_request_closed_by_removal',
        'provider_business_request', associated.request_id
      from unnest(v_associated_request_ids) as associated(request_id);
    v_log_action := 'provider_business_request_removed';
  elsif p_decision = 'verify' and not v_can_remove then
    if v_request.status = 'verifying' then return true; end if;
    update public.provider_claim_or_removal_requests set status = 'verifying'
      where id = p_request_id;
    v_log_action := 'provider_business_request_verifying';
  elsif p_decision = 'close' and v_request.status = 'verifying' then
    update public.provider_claim_or_removal_requests
      set status = 'resolved', requester_contact = null, note = null
      where id = p_request_id;
    v_log_action := 'provider_business_request_closed';
  else
    return false;
  end if;

  insert into public.operator_actions(actor_id, action, target_type, target_id)
    values (p_operator_user_id, v_log_action, 'provider_business_request', p_request_id);
  return true;
end $$;

revoke all on function public.decide_provider_business_request(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.decide_provider_business_request(uuid, uuid, text)
  to service_role;
