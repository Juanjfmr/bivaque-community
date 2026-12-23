-- ADR 0002: fila privada e recibos uniformes, apartados da ficha pública.
alter table public.provider_profiles
  drop constraint provider_profiles_listing_source_check,
  add constraint provider_profiles_listing_source_check
    check (listing_source in ('owner', 'seed_whatsapp', 'seed_directory', 'member_suggestion'));

alter type public.notification_type add value 'provider_suggestion_reviewed';

create table private.provider_suggestions (
  id uuid primary key default gen_random_uuid(),
  author_user_id uuid not null references auth.users(id) on delete cascade,
  locality_id uuid not null references public.localities(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 80),
  category public.provider_category not null,
  neighborhood text not null check (char_length(neighborhood) between 1 and 100),
  phone text,
  photo_path text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (phone is null or phone ~ '^\+55[0-9]{10,11}$'),
  check (photo_path is null or (phone is not null and photo_path = id::text)),
  check (decided_at is null or (phone is null and photo_path is null))
);
alter table private.provider_suggestions enable row level security;
alter table private.provider_suggestions force row level security;
revoke all on private.provider_suggestions from public, anon, authenticated, service_role;

create unique index provider_suggestions_pending_phone_idx
  on private.provider_suggestions (phone) where phone is not null and decided_at is null;
create index provider_suggestions_queue_idx
  on private.provider_suggestions (created_at, id) where decided_at is null;
create index provider_suggestions_author_idx
  on private.provider_suggestions (author_user_id, created_at desc, id desc);
create index provider_suggestions_daily_idx on private.provider_suggestions (created_at, author_user_id);
create index provider_suggestions_locality_idx on private.provider_suggestions (locality_id);
create index provider_suggestions_photo_idx
  on private.provider_suggestions (photo_path) where photo_path is not null;
create index provider_profiles_secondary_phone_active_idx
  on public.provider_profiles (secondary_phone) where secondary_phone is not null and not is_deleted;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('provider-suggestion-photos', 'provider-suggestion-photos', false, 3145728,
        array['image/jpeg', 'image/png', 'image/webp']);

create function private.provider_suggestion_phone_blocked(p_phone text, p_except uuid default null)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  v_suppressed boolean;
  v_listed boolean;
  v_pending boolean;
begin
  -- Mesma compatibilidade de hashes legados usada pela carga E.164.
  select exists (
    select 1 from private.cold_start_suppressed_phones where phone_hash = any(array[
      extensions.digest(p_phone, 'sha256'),
      extensions.digest(substr(p_phone, 4), 'sha256'),
      extensions.digest('0' || substr(p_phone, 4), 'sha256')
    ])
  ) into v_suppressed;
  select exists (
    select 1 from public.provider_profiles
    where not is_deleted and (contact_phone = p_phone or secondary_phone = p_phone)
  ) into v_listed;
  select exists (
    select 1 from private.provider_suggestions
    where phone = p_phone and decided_at is null and id is distinct from p_except
  ) into v_pending;
  return v_suppressed or v_listed or v_pending;
end $$;
revoke all on function private.provider_suggestion_phone_blocked(text, uuid)
  from public, anon, authenticated, service_role;

create function public.check_provider_suggestion_submission(p_locality_id uuid, p_has_photo boolean)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_write_own_content() or not exists (
    select 1 from public.locality_memberships m where m.user_id = auth.uid()
      and m.locality_id = p_locality_id and m.kind = 'current' and m.access = 'active'
  ) then
    raise exception 'suggestion write denied' using errcode = '42501';
  end if;
  if p_has_photo and not private.has_level_two() then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
end $$;
revoke all on function public.check_provider_suggestion_submission(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.check_provider_suggestion_submission(uuid, boolean) to authenticated;

create function public.submit_provider_suggestion(
  p_locality_id uuid, p_display_name text, p_category public.provider_category,
  p_neighborhood text, p_phone text, p_photo_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid := coalesce(p_photo_id, gen_random_uuid());
  v_family uuid;
  v_phone text;
  v_blocked boolean;
  v_day timestamptz := date_trunc('day', now(), 'America/Manaus');
begin
  perform public.check_provider_suggestion_submission(p_locality_id, p_photo_id is not null);
  v_phone := private.phone_e164(p_phone);
  if v_phone is null then raise exception 'invalid phone' using errcode = '22023'; end if;
  if p_photo_id is not null and not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'provider-suggestion-photos' and o.name = p_photo_id::text
      and o.user_metadata->>'suggestionBinding' =
        encode(extensions.digest(v_user::text || p_photo_id::text, 'sha256'), 'hex')
      and o.created_at > now() - interval '10 minutes'
  ) then
    raise exception 'invalid photo' using errcode = '22023';
  end if;

  -- Serializa a cota entre familiares e estabiliza os vínculos durante a escrita.
  lock table private.family_account_links in share mode;
  v_family := private.family_key(v_user);
  perform pg_advisory_xact_lock(hashtextextended('provider-suggestions:' || v_family::text, 0));
  if (
    select count(*) from private.provider_suggestions s
    where s.created_at >= v_day and private.family_key(s.author_user_id) = v_family
  ) >= 5 then
    raise exception 'suggestion limit' using errcode = '54000';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cold-start-provider-import', 0));
  v_blocked := private.provider_suggestion_phone_blocked(v_phone);
  -- Mesmo insert, recibo, fila, cota e revisão. A triagem descarta o material
  -- sensível antes de persistir e não fornece motivo nem resultado ao autor.
  insert into private.provider_suggestions
    (id, author_user_id, locality_id, display_name, category, neighborhood, phone, photo_path)
  values (v_id, v_user, p_locality_id, btrim(p_display_name), p_category, btrim(p_neighborhood),
          case when not v_blocked then v_phone end,
          case when not v_blocked then p_photo_id::text end);
  return v_id;
end $$;
revoke all on function public.submit_provider_suggestion(uuid,text,public.provider_category,text,text,uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.submit_provider_suggestion(uuid,text,public.provider_category,text,text,uuid)
  to authenticated;

create function public.read_my_provider_suggestions(p_after uuid default null)
returns table(id uuid, display_name text, category public.provider_category, neighborhood text,
              created_at timestamptz, reviewed boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.display_name, s.category, s.neighborhood, s.created_at, s.decided_at is not null
  from private.provider_suggestions s
  where s.author_user_id = auth.uid()
    and (s.decided_at is not null or s.created_at > now() - interval '90 days')
    and (p_after is null or (s.created_at, s.id) < (
      select a.created_at, a.id from private.provider_suggestions a
      where a.id = p_after and a.author_user_id = auth.uid()
    ))
  order by s.created_at desc, s.id desc limit 26;
$$;
revoke all on function public.read_my_provider_suggestions(uuid) from public, anon, authenticated, service_role;
grant execute on function public.read_my_provider_suggestions(uuid) to authenticated;

create function public.operator_list_provider_suggestions(p_operator_id uuid, p_offset integer default 0)
returns table(id uuid, display_name text, category public.provider_category, neighborhood text,
              city_name text, state_code text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.is_current_user_operator(p_operator_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;
  return query
    select s.id, s.display_name, s.category, s.neighborhood, l.city_name::text, l.state_code::text, s.created_at
    from private.provider_suggestions s join public.localities l on l.id = s.locality_id
    where s.decided_at is null and s.created_at > now() - interval '90 days'
    order by s.created_at, s.id limit 26 offset greatest(coalesce(p_offset, 0), 0);
end $$;
revoke all on function public.operator_list_provider_suggestions(uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.operator_list_provider_suggestions(uuid, integer) to service_role;

create function public.operator_read_provider_suggestion(p_operator_id uuid, p_suggestion_id uuid)
returns table(id uuid, display_name text, category public.provider_category, neighborhood text,
              city_name text, state_code text, phone text, photo_path text, similar_names text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.is_current_user_operator(p_operator_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;
  return query
    select s.id, s.display_name, s.category, s.neighborhood, l.city_name::text, l.state_code::text,
           s.phone, s.photo_path, array(
      select candidate.name
      from (
        select p.display_name as name from public.provider_profiles p
        where not p.is_deleted and private.provider_locality_id(p.id) = s.locality_id
          and exists (select 1 from unnest(p.neighborhoods_served) b
                      where lower(btrim(b)) = lower(s.neighborhood))
        union
        select other.display_name from private.provider_suggestions other
        where other.id <> s.id and other.locality_id = s.locality_id
          and other.decided_at is null and other.phone is not null
          and other.created_at > now() - interval '90 days'
          and lower(other.neighborhood) = lower(s.neighborhood)
      ) candidate
      where extensions.similarity(lower(candidate.name), lower(s.display_name)) >= 0.45
      order by extensions.similarity(lower(candidate.name), lower(s.display_name)) desc, candidate.name limit 5
    )
    from private.provider_suggestions s join public.localities l on l.id = s.locality_id
    where s.id = p_suggestion_id and s.decided_at is null and s.created_at > now() - interval '90 days';
end $$;
revoke all on function public.operator_read_provider_suggestion(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.operator_read_provider_suggestion(uuid, uuid) to service_role;

create function public.operator_decide_provider_suggestion(
  p_operator_id uuid, p_suggestion_id uuid, p_decision text,
  p_display_name text default null, p_category public.provider_category default null,
  p_neighborhood text default null, p_phone text default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_suggestion private.provider_suggestions%rowtype;
  v_phone text;
  v_provider uuid;
  v_action text;
begin
  if not coalesce(public.is_current_user_operator(p_operator_id), false) then
    raise exception 'operator required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('publish', 'reject') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  v_action := case when p_decision = 'publish' then 'provider_suggestion_published'
                   else 'provider_suggestion_rejected' end;
  perform pg_advisory_xact_lock(hashtextextended('cold-start-provider-import', 0));
  select * into v_suggestion from private.provider_suggestions
  where id = p_suggestion_id for update;
  if not found then return false; end if;
  if v_suggestion.decided_at is not null then
    return exists (
      select 1 from public.operator_actions where target_type = 'provider_suggestion'
        and target_id = p_suggestion_id and action = v_action
    );
  end if;
  if v_suggestion.created_at <= now() - interval '90 days' then return false; end if;

  if p_decision = 'publish' then
    if v_suggestion.phone is null
       or private.provider_suggestion_phone_blocked(v_suggestion.phone, v_suggestion.id) then
      return false;
    end if;
    v_phone := private.phone_e164(coalesce(p_phone, v_suggestion.phone));
    if v_phone is null or private.provider_suggestion_phone_blocked(v_phone, v_suggestion.id) then
      return false;
    end if;
    if p_neighborhood is not null and char_length(btrim(p_neighborhood)) not between 1 and 100 then
      raise exception 'invalid neighborhood' using errcode = '22023';
    end if;
    insert into public.provider_profiles
      (owner_user_id, display_name, category, neighborhoods_served, contact_phone, listing_source, contact_is_public)
    values (null, coalesce(btrim(p_display_name), v_suggestion.display_name),
            coalesce(p_category, v_suggestion.category),
            array[coalesce(btrim(p_neighborhood), v_suggestion.neighborhood)],
            v_phone, 'member_suggestion', true)
    returning id into v_provider;
    insert into public.provider_reach (provider_id, scope_type, scope_id, source, active)
    values (v_provider, 'locality', v_suggestion.locality_id, 'free', true);
  end if;

  update private.provider_suggestions set decided_at = now(), phone = null, photo_path = null
    where id = p_suggestion_id;
  insert into public.operator_actions(actor_id, action, target_type, target_id)
    values (p_operator_id, v_action, 'provider_suggestion', p_suggestion_id);
  insert into public.notifications(recipient_user_id, type, action, target_type, target_id)
    values (v_suggestion.author_user_id, 'provider_suggestion_reviewed', 'reviewed',
            'provider_suggestion', p_suggestion_id);
  return true;
end $$;
revoke all on function public.operator_decide_provider_suggestion(uuid,uuid,text,text,public.provider_category,text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.operator_decide_provider_suggestion(uuid,uuid,text,text,public.provider_category,text,text)
  to service_role;

create function private.expire_provider_suggestions()
returns void language sql security definer set search_path = '' as $$
  delete from private.provider_suggestions where decided_at is null and created_at <= now() - interval '90 days';
$$;
revoke all on function private.expire_provider_suggestions() from public, anon, authenticated, service_role;
select cron.schedule('bivaque-provider-suggestions-expiry', '17 * * * *',
  'select private.expire_provider_suggestions()');

-- O worker existente descarta fotos desvinculadas após decisão ou triagem.
-- A margem cobre staging interrompido: o envio só vincula fotos de até 10 min.
create function public.list_provider_suggestion_photo_removals()
returns table(photo_path text) language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'provider-suggestion-photos'
    and not exists (select 1 from private.provider_suggestions s where s.photo_path = o.name)
    and (
      o.created_at <= now() - interval '1 hour' or exists (
        select 1 from private.provider_suggestions s
        where s.id = case when o.name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
                          then o.name::uuid end
      )
    )
  order by o.created_at, o.id limit 100;
$$;
revoke all on function public.list_provider_suggestion_photo_removals()
  from public, anon, authenticated, service_role;
grant execute on function public.list_provider_suggestion_photo_removals() to service_role;

-- As seguintes redefinições ampliam somente os filtros de origem. CREATE OR
-- REPLACE conserva os ACLs, inclusive as funções internas sem grant de execução.

create or replace function public.import_cold_start_provider(
  p_phone text, p_secondary_phone text, p_display_name text, p_category public.provider_category,
  p_bio text, p_instagram_handle text, p_external_url text, p_seed_referrals_count integer,
  p_neighborhoods_served text[], p_locality_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_phone text := private.cold_start_canonical_phone(p_phone);
  v_secondary_phone text := private.cold_start_canonical_phone(p_secondary_phone);
  v_phone_hashes bytea[];
  v_secondary_hashes bytea[] := '{}';
begin
  if v_phone is null or v_phone !~ '^\+55[0-9]{10,11}$'
     or (v_secondary_phone is not null and v_secondary_phone !~ '^\+55[0-9]{10,11}$') then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  -- Hash E.164, hash nacional legado e o hash legado com o zero de discagem
  -- (o canônico antigo devolvia '0800...' e '0' + DDD + número como estavam).
  v_phone_hashes := array[
    extensions.digest(v_phone, 'sha256'),
    extensions.digest(substr(v_phone, 4), 'sha256'),
    extensions.digest('0' || substr(v_phone, 4), 'sha256')
  ];
  if v_secondary_phone is not null then
    v_secondary_hashes := array[
      extensions.digest(v_secondary_phone, 'sha256'),
      extensions.digest(substr(v_secondary_phone, 4), 'sha256'),
      extensions.digest('0' || substr(v_secondary_phone, 4), 'sha256')
    ];
  end if;
  if exists (
    select 1 from private.cold_start_suppressed_phones where phone_hash = any(v_phone_hashes)
  ) or (v_secondary_phone is not null and exists (
    select 1 from private.cold_start_suppressed_phones where phone_hash = any(v_secondary_hashes)
  )) then
    return null;
  end if;
  select id into v_id from public.provider_profiles
   where not is_deleted and private.cold_start_canonical_phone(contact_phone) = v_phone
     and owner_user_id is null and listing_source in ('seed_whatsapp', 'seed_directory', 'member_suggestion')
     and exists (select 1 from public.provider_reach r where r.provider_id = provider_profiles.id
       and r.scope_type = 'locality' and r.scope_id = p_locality_id and r.source = 'free' and r.active)
   for update;
  if v_id is not null then return v_id; end if;
  if exists (select 1 from public.provider_profiles where not is_deleted and
     (private.cold_start_canonical_phone(contact_phone) = v_phone or private.cold_start_canonical_phone(secondary_phone) = v_phone or
       (v_secondary_phone is not null and (private.cold_start_canonical_phone(contact_phone) = v_secondary_phone or private.cold_start_canonical_phone(secondary_phone) = v_secondary_phone)))) then
    return null;
  end if;
  insert into public.provider_profiles (owner_user_id, contact_phone, secondary_phone, display_name, category, bio, instagram_handle, external_url, seed_referrals_count, neighborhoods_served, listing_source, contact_is_public)
  values (null, v_phone, v_secondary_phone, p_display_name, p_category, p_bio, p_instagram_handle, p_external_url, p_seed_referrals_count, coalesce(p_neighborhoods_served, '{}'), 'seed_whatsapp', true)
  returning id into v_id;
  if v_id is not null then
    insert into public.provider_reach (provider_id, scope_type, scope_id, source, active) values (v_id, 'locality', p_locality_id, 'free', true);
  end if;
  return v_id;
end $$;

create or replace function public.attach_cold_start_provider_photo(p_provider_id uuid, p_photo_path text, p_position integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_photo_path is null or length(p_photo_path) not between 1 and 500 or p_position is null or p_position < 0 then
    raise exception 'invalid photo' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  perform 1 from public.provider_profiles p where p.id = p_provider_id and not p.is_deleted
    and p.owner_user_id is null and p.listing_source in ('seed_whatsapp', 'seed_directory', 'member_suggestion') for update;
  if not found then return false; end if;
  if not exists (select 1 from public.provider_portfolio_photos where provider_id = p_provider_id and photo_path = p_photo_path) then
    insert into public.provider_portfolio_photos (provider_id, photo_path, position) values (p_provider_id, p_photo_path, p_position);
  end if;
  return true;
end $$;

create or replace function public.reserve_cold_start_provider_photo(p_provider_id uuid, p_photo_path text, p_position integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_photo_path is null or length(p_photo_path) not between 1 and 500 or p_position is null or p_position < 0 then
    raise exception 'invalid photo reservation' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  perform 1 from public.provider_profiles p where p.id = p_provider_id and not p.is_deleted
    and p.owner_user_id is null and p.listing_source in ('seed_whatsapp', 'seed_directory', 'member_suggestion') for update;
  if not found then return null; end if;
  update private.cold_start_photo_reservations set state = 'abandoned'
    where provider_id = p_provider_id and position = p_position and state = 'pending' and expires_at <= now();
  if exists (select 1 from public.provider_portfolio_photos where provider_id = p_provider_id and position = p_position)
     or exists (select 1 from private.cold_start_photo_reservations where provider_id = p_provider_id and position = p_position and state = 'pending')
     or exists (select 1 from public.provider_portfolio_photos where photo_path = p_photo_path)
     or exists (select 1 from private.cold_start_photo_deletions where photo_path = p_photo_path)
     or exists (select 1 from storage.objects where bucket_id = 'provider-photos' and name = p_photo_path) then
    return null;
  end if;
  insert into private.cold_start_photo_reservations(provider_id, photo_path, position)
    values (p_provider_id, p_photo_path, p_position) on conflict (photo_path) do nothing returning id into v_id;
  return v_id;
end $$;

create or replace function public.finalize_cold_start_provider_photo(p_reservation_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_reservation private.cold_start_photo_reservations%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  select * into v_reservation from private.cold_start_photo_reservations where id = p_reservation_id for update;
  if not found then return false; end if;
  if v_reservation.state = 'attached' then return true; end if;
  if v_reservation.state <> 'pending' then return false; end if;
  if v_reservation.expires_at <= now() or not exists (
    select 1 from public.provider_profiles where id = v_reservation.provider_id and not is_deleted
      and owner_user_id is null and listing_source in ('seed_whatsapp', 'seed_directory', 'member_suggestion')
  ) then
    update private.cold_start_photo_reservations set state = 'abandoned' where id = p_reservation_id;
    return false;
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'provider-photos' and name = v_reservation.photo_path) then
    return false;
  end if;
  if not public.attach_cold_start_provider_photo(v_reservation.provider_id, v_reservation.photo_path, v_reservation.position) then
    update private.cold_start_photo_reservations set state = 'abandoned' where id = p_reservation_id;
    return false;
  end if;
  update private.cold_start_photo_reservations set state = 'attached' where id = p_reservation_id;
  return true;
end $$;

create or replace function public.decide_provider_business_request(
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
    and v_provider.listing_source in ('seed_whatsapp', 'seed_directory', 'member_suggestion');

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

create or replace function public.remove_cold_start_provider(p_provider_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_provider public.provider_profiles%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  select * into v_provider from public.provider_profiles where id = p_provider_id and not is_deleted
    and owner_user_id is null and listing_source in ('seed_whatsapp', 'seed_directory', 'member_suggestion') for update;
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
  delete from public.provider_referrals where provider_id = p_provider_id;
  update public.provider_profiles set is_deleted = true, display_name = 'Removido', bio = null,
    contact_phone = null, secondary_phone = null, instagram_handle = null, external_url = null,
    opening_hours = null, neighborhoods_served = '{}', contact_is_public = false
    where id = p_provider_id;
  update public.provider_claim_or_removal_requests set requester_contact = null, note = null, status = 'resolved'
    where provider_id = p_provider_id;
  return true;
end $$;
