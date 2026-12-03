-- COLD-001, auditoria MEDIUM 2: a remoção da ficha comunitária levava nome,
-- telefones, fotos e o pedido, mas deixava as notas da vizinhança (dado de
-- terceiro, com o corpo escrito por quem mora perto). A função é redefinida com
-- o mesmo nome, assinatura, grants e `search_path` vazio; a única diferença é o
-- DELETE das notas da ficha removida.
create or replace function public.remove_cold_start_provider(p_provider_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_provider public.provider_profiles%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  select * into v_provider from public.provider_profiles where id = p_provider_id and not is_deleted
    and owner_user_id is null and listing_source in ('seed_whatsapp', 'seed_directory') for update;
  if not found then return false; end if;
  insert into private.cold_start_suppressed_phones (phone_hash)
    select extensions.digest(private.cold_start_canonical_phone(phone), 'sha256') from unnest(array[v_provider.contact_phone, v_provider.secondary_phone]) as phone
    where phone is not null on conflict do nothing;
  update private.cold_start_photo_reservations set state = 'abandoned'
    where provider_id = p_provider_id and state = 'pending';
  insert into private.cold_start_photo_deletions (photo_path)
    select photo_path from public.provider_portfolio_photos where provider_id = p_provider_id
    on conflict (photo_path) do nothing;
  delete from public.provider_portfolio_photos where provider_id = p_provider_id;
  delete from public.provider_neighbor_notes where provider_id = p_provider_id;
  update public.provider_profiles set is_deleted = true, display_name = 'Removido', bio = null,
    contact_phone = null, secondary_phone = null, instagram_handle = null, external_url = null,
    opening_hours = null, neighborhoods_served = '{}', contact_is_public = false
    where id = p_provider_id;
  update public.provider_claim_or_removal_requests set requester_contact = null, note = null, status = 'resolved'
    where provider_id = p_provider_id;
  return true;
end $$;
-- Só decide_provider_business_request chama esta função (20261203214231): nem cliente nem o servidor.
revoke all on function public.remove_cold_start_provider(uuid) from public, anon, authenticated, service_role;
