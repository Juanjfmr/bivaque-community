-- Cold-start: fichas comunitárias com leitura limitada ao alcance.
alter table public.provider_profiles alter column owner_user_id drop not null;
alter table public.provider_profiles
  add column instagram_handle text check (instagram_handle is null or (char_length(instagram_handle) between 2 and 60 and instagram_handle ~ '^@[a-zA-Z0-9._]+$')),
  add column external_url text check (external_url is null or (char_length(external_url) between 10 and 300 and external_url ~ '^https?://')),
  add column secondary_phone text check (secondary_phone is null or secondary_phone ~ '^\+?[0-9]{10,15}$'),
  add column seed_referrals_count integer not null default 0 check (seed_referrals_count >= 0),
  add column listing_source text not null default 'owner' check (listing_source in ('owner', 'seed_whatsapp', 'seed_directory')),
  add column claimed_at timestamptz;
update public.provider_profiles set claimed_at = created_at where owner_user_id is not null;
grant select (instagram_handle, external_url, seed_referrals_count, listing_source, claimed_at) on public.provider_profiles to authenticated;
revoke select (secondary_phone) on public.provider_profiles from public, anon, authenticated;
-- Não deixar o GRANT de tabela antigo permitir forjar procedência ou reivindicação.
revoke insert, update on public.provider_profiles from authenticated;
grant insert (id, owner_user_id, display_name, category, bio, contact_phone, contact_is_public, is_deleted, created_at, updated_at, opening_hours, neighborhoods_served) on public.provider_profiles to authenticated;
grant update (id, owner_user_id, display_name, category, bio, contact_phone, contact_is_public, is_deleted, created_at, updated_at, opening_hours, neighborhoods_served) on public.provider_profiles to authenticated;


create or replace function private.can_see_provider(p_provider_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.provider_profiles p
     where p.id = p_provider_id
       and p.owner_user_id = (select auth.uid())
  )
  or exists (
    select 1
      from public.provider_profiles p
      join public.provider_reach r
        on r.provider_id = p.id
       and r.active
     where p.id = p_provider_id
       and p.is_deleted = false
       and (
         (p.owner_user_id is null and r.source = 'free' and (
           (r.scope_type = 'locality' and private.is_locality_member(r.scope_id))
           or (r.scope_type = 'community' and exists (
             select 1 from public.community_memberships cm
              where cm.community_id = r.scope_id and cm.user_id = (select auth.uid())
                and cm.status = 'approved'
           ))
         ))
         or (
           exists (
             select 1
               from public.provider_accounts pa
              where pa.auth_user_id = p.owner_user_id
                and pa.revoked_at is null
           )
           and (
             (
               r.scope_type = 'community'
               and exists (
                 select 1
                   from public.community_memberships cm
                  where cm.community_id = r.scope_id
                    and cm.user_id = (select auth.uid())
                    and cm.status = 'approved'
               )
             )
             or (
               r.scope_type = 'locality'
               and exists (
                 select 1
                   from public.locality_memberships lm
                  where lm.locality_id = r.scope_id
                    and lm.user_id = (select auth.uid())
               )
             )
           )
         )
         or (
           not exists (
             select 1 from public.provider_accounts pa
              where pa.auth_user_id = p.owner_user_id
           )
           and r.scope_type = 'locality'
           and r.source = 'free'
           and exists (
             select 1
               from public.locality_memberships owner_membership
              where owner_membership.user_id = p.owner_user_id
                and owner_membership.locality_id = r.scope_id
                and owner_membership.kind = 'current'
                and owner_membership.access = 'active'
           )
           and exists (
           select 1
               from public.locality_memberships viewer_membership
              where viewer_membership.user_id = (select auth.uid())
                and viewer_membership.locality_id = r.scope_id
                and viewer_membership.kind = 'current'
                and viewer_membership.access = 'active'
         )
         )
       )
  );
$$;


create function public.get_provider_contact_phones(p_provider_id uuid)
returns table (contact_phone text, secondary_phone text)
language sql stable security definer set search_path = '' as $$
  select p.contact_phone, p.secondary_phone from public.provider_profiles p
   where p.id = p_provider_id and (select auth.uid()) is not null
     and not p.is_deleted and private.can_see_provider(p.id)
     and (p.contact_is_public or p.owner_user_id = (select auth.uid()));
$$;
revoke all on function public.get_provider_contact_phones(uuid) from public, anon, authenticated;
grant execute on function public.get_provider_contact_phones(uuid) to authenticated;

create table public.provider_claim_or_removal_requests (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id),
  action text not null check (action in ('claim', 'remove')),
  requester_contact text,
  note text,
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);
alter table public.provider_claim_or_removal_requests enable row level security;
alter table public.provider_claim_or_removal_requests force row level security;
revoke all on public.provider_claim_or_removal_requests from public, anon, authenticated, service_role;
grant select, update on public.provider_claim_or_removal_requests to service_role;

-- Supressão privada: o importador e o procedimento de remoção compartilham o lock.
create table private.cold_start_suppressed_phones (
  phone_hash bytea primary key,
  created_at timestamptz not null default now()
);
alter table private.cold_start_suppressed_phones enable row level security;
alter table private.cold_start_suppressed_phones force row level security;
revoke all on private.cold_start_suppressed_phones from public, anon, authenticated, service_role;

-- Telefones brasileiros de legado podem ter +55; o valor nacional é canônico.
create function private.cold_start_canonical_phone(p_phone text)
returns text language sql immutable set search_path = '' as $$
  select case when p_phone ~ '^\+55[0-9]{10,11}$' then substr(p_phone, 4) else p_phone end;
$$;
revoke all on function private.cold_start_canonical_phone(text) from public, anon, authenticated, service_role;

-- Serializa escritas de telefones com a checagem de duplicidade do seed.
-- Escritas de titulares continuam aceitando duplicatas sem revelar terceiros.
create function private.lock_cold_start_phone_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  return new;
end $$;
revoke all on function private.lock_cold_start_phone_write() from public, anon, authenticated, service_role;
create trigger provider_profiles_phone_write_lock
  before insert or update of contact_phone, secondary_phone on public.provider_profiles
  for each row execute function private.lock_cold_start_phone_write();

create function public.import_cold_start_provider(
  p_phone text, p_secondary_phone text, p_display_name text, p_category public.provider_category,
  p_bio text, p_instagram_handle text, p_external_url text, p_seed_referrals_count integer,
  p_neighborhoods_served text[], p_locality_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_phone text := private.cold_start_canonical_phone(p_phone);
  v_secondary_phone text := private.cold_start_canonical_phone(p_secondary_phone);
begin
  if v_phone is null or v_phone !~ '^([0-9]{10,11}|0800[0-9]{7})$'
     or (v_secondary_phone is not null and v_secondary_phone !~ '^([0-9]{10,11}|0800[0-9]{7})$') then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  -- Lock global da carga: a remoção e a foto usam a mesma chave, inclusive
  -- quando os dois números aparecem invertidos em cargas distintas.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  if exists (select 1 from private.cold_start_suppressed_phones where phone_hash = extensions.digest(v_phone, 'sha256'))
     or (v_secondary_phone is not null and exists (select 1 from private.cold_start_suppressed_phones where phone_hash = extensions.digest(v_secondary_phone, 'sha256'))) then
    return null;
  end if;
  select id into v_id from public.provider_profiles
   where not is_deleted and private.cold_start_canonical_phone(contact_phone) = v_phone
     and owner_user_id is null and listing_source in ('seed_whatsapp', 'seed_directory')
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
revoke all on function public.import_cold_start_provider(text,text,text,public.provider_category,text,text,text,integer,text[],uuid) from public, anon, authenticated;
grant execute on function public.import_cold_start_provider(text,text,text,public.provider_category,text,text,text,integer,text[],uuid) to service_role;

-- Limite dedicado por hash HMAC de IP; somente servidor escolhe a chave.
create table private.cold_start_claim_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null default now(), hits integer not null default 1
);
alter table private.cold_start_claim_limits enable row level security;
alter table private.cold_start_claim_limits force row level security;
revoke all on private.cold_start_claim_limits from public, anon, authenticated, service_role;
create function public.cold_start_claim_attempt(p_key_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_hits integer;
begin
  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid limiter key' using errcode = '22023';
  end if;
  delete from private.cold_start_claim_limits where window_start < now() - interval '1 day';
  insert into private.cold_start_claim_limits as l (key_hash) values (p_key_hash)
  on conflict (key_hash) do update set
    hits = case when l.window_start <= now() - interval '1 hour' then 1 else l.hits + 1 end,
    window_start = case when l.window_start <= now() - interval '1 hour' then now() else l.window_start end
  returning hits into v_hits;
  return v_hits <= 5;
end $$;
revoke all on function public.cold_start_claim_attempt(text) from public, anon, authenticated;
grant execute on function public.cold_start_claim_attempt(text) to service_role;

-- Anexar é idempotente e revalida a ficha após a carga; nunca altera ficha reivindicada.
create function public.attach_cold_start_provider_photo(p_provider_id uuid, p_photo_path text, p_position integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_photo_path is null or length(p_photo_path) not between 1 and 500 or p_position is null or p_position < 0 then
    raise exception 'invalid photo' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  perform 1 from public.provider_profiles p where p.id = p_provider_id and not p.is_deleted
    and p.owner_user_id is null and p.listing_source in ('seed_whatsapp', 'seed_directory') for update;
  if not found then return false; end if;
  if not exists (select 1 from public.provider_portfolio_photos where provider_id = p_provider_id and photo_path = p_photo_path) then
    insert into public.provider_portfolio_photos (provider_id, photo_path, position) values (p_provider_id, p_photo_path, p_position);
  end if;
  return true;
end $$;
revoke all on function public.attach_cold_start_provider_photo(uuid,text,integer) from public, anon, authenticated;
-- O servidor usa apenas a finalização de reserva; sem caminho alternativo de upload.
revoke all on function public.attach_cold_start_provider_photo(uuid,text,integer) from service_role;

-- Caminhos ficam na fila privada até confirmação da exclusão no Storage.
create table private.cold_start_photo_deletions (
  id uuid primary key default gen_random_uuid(),
  photo_path text not null unique,
  created_at timestamptz not null default now()
);
alter table private.cold_start_photo_deletions enable row level security;
alter table private.cold_start_photo_deletions force row level security;
revoke all on private.cold_start_photo_deletions from public, anon, authenticated, service_role;

create function public.list_cold_start_photo_deletions()
returns table(id uuid, photo_path text) language sql security definer set search_path = '' as $$
  select d.id, d.photo_path from private.cold_start_photo_deletions d order by d.created_at, d.id limit 100;
$$;
create function public.ack_cold_start_photo_deletion(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from private.cold_start_photo_deletions where id = p_id;
$$;
revoke all on function public.list_cold_start_photo_deletions() from public, anon, authenticated;
revoke all on function public.ack_cold_start_photo_deletion(uuid) from public, anon, authenticated;
grant execute on function public.list_cold_start_photo_deletions() to service_role;
grant execute on function public.ack_cold_start_photo_deletion(uuid) to service_role;


-- Cada tentativa usa um caminho novo. Reservas abandonadas ficam como tombstones
-- permanentes para que a varredura repetida alcance upload tardio após uma falha.
create table private.cold_start_photo_reservations (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id),
  photo_path text not null unique,
  position integer not null check (position >= 0),
  state text not null default 'pending' check (state in ('pending', 'attached', 'abandoned')),
  expires_at timestamptz not null default now() + interval '1 hour',
  created_at timestamptz not null default now()
);
alter table private.cold_start_photo_reservations enable row level security;
alter table private.cold_start_photo_reservations force row level security;
revoke all on private.cold_start_photo_reservations from public, anon, authenticated, service_role;

create function public.reserve_cold_start_provider_photo(p_provider_id uuid, p_photo_path text, p_position integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_photo_path is null or length(p_photo_path) not between 1 and 500 or p_position is null or p_position < 0 then
    raise exception 'invalid photo reservation' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  perform 1 from public.provider_profiles p where p.id = p_provider_id and not p.is_deleted
    and p.owner_user_id is null and p.listing_source in ('seed_whatsapp','seed_directory') for update;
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

create function public.finalize_cold_start_provider_photo(p_reservation_id uuid)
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
      and owner_user_id is null and listing_source in ('seed_whatsapp','seed_directory')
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

-- Paginar até vazio em cada varredura; repetir periodicamente, inclusive para
-- caminhos já apagados. Não confirmar/remover tombstone: upload pode chegar tarde.
create function public.list_abandoned_cold_start_photos(p_after uuid default null)
returns table(id uuid, photo_path text) language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  update private.cold_start_photo_reservations set state = 'abandoned'
    where state = 'pending' and expires_at <= now();
  return query select r.id, r.photo_path from private.cold_start_photo_reservations r
    where r.state = 'abandoned' and (p_after is null or r.id > p_after) order by r.id limit 100;
end $$;
revoke all on function public.reserve_cold_start_provider_photo(uuid,text,integer) from public, anon, authenticated;
revoke all on function public.finalize_cold_start_provider_photo(uuid) from public, anon, authenticated;
revoke all on function public.list_abandoned_cold_start_photos(uuid) from public, anon, authenticated;
grant execute on function public.reserve_cold_start_provider_photo(uuid,text,integer) to service_role;
grant execute on function public.finalize_cold_start_provider_photo(uuid) to service_role;
grant execute on function public.list_abandoned_cold_start_photos(uuid) to service_role;

-- A remoção resolve pedidos, destrói os dados e conserva somente hashes dos telefones.
create function public.remove_cold_start_provider(p_provider_id uuid)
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
  update public.provider_profiles set is_deleted = true, display_name = 'Removido', bio = null,
    contact_phone = null, secondary_phone = null, instagram_handle = null, external_url = null,
    opening_hours = null, neighborhoods_served = '{}', contact_is_public = false
    where id = p_provider_id;
  update public.provider_claim_or_removal_requests set requester_contact = null, note = null, status = 'resolved'
    where provider_id = p_provider_id;
  return true;
end $$;
revoke all on function public.remove_cold_start_provider(uuid) from public, anon, authenticated;
grant execute on function public.remove_cold_start_provider(uuid) to service_role;
create table public.provider_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, provider_id)
);
alter table public.provider_favorites enable row level security;
alter table public.provider_favorites force row level security;
revoke all on public.provider_favorites from public, anon, authenticated;
grant select, insert, delete on public.provider_favorites to authenticated;
grant all on public.provider_favorites to service_role;
create policy provider_favorites_read on public.provider_favorites for select to authenticated
  using (user_id = (select auth.uid()) and private.can_see_provider(provider_id)
    and exists (select 1 from public.provider_profiles p where p.id = provider_id and not p.is_deleted));
create policy provider_favorites_insert on public.provider_favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.can_write_own_content()) and private.can_see_provider(provider_id)
    and exists (select 1 from public.provider_profiles p where p.id = provider_id and not p.is_deleted));
create policy provider_favorites_delete on public.provider_favorites for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.can_write_own_content()) and private.can_see_provider(provider_id)
    and exists (select 1 from public.provider_profiles p where p.id = provider_id and not p.is_deleted));

-- O servidor resolve a sessão e envia apenas seu user id confiável. O lock é o
-- mesmo da remoção; nenhuma decisão de autorização vem do corpo do pedido.
create function public.submit_provider_claim_or_removal(
  p_user_id uuid, p_provider_id uuid, p_action text, p_requester_contact text, p_note text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old_sub text := current_setting('request.jwt.claim.sub', true);
  v_old_claims text := current_setting('request.jwt.claims', true);
begin
  if p_user_id is null or p_provider_id is null or p_action is null or p_action not in ('claim', 'remove')
    or p_requester_contact is null or length(p_requester_contact) not between 1 and 300
    or (p_note is not null and length(p_note) > 2000) then
    return;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cold-start-provider-import', 0));
  -- Bloqueia inserções concorrentes de suspensão/exclusão que referenciam auth.users.
  perform 1 from auth.users where id = p_user_id for update;
  if not found then return; end if;
  -- Garante que alcance e filiação não mudem entre a checagem e a gravação.
  lock table public.provider_reach, public.locality_memberships, public.community_memberships,
    public.provider_accounts in share mode;
  perform 1 from public.provider_profiles where id = p_provider_id and not is_deleted for update;
  if not found then return; end if;
  -- Helpers legados dependem de auth.uid(); restaura ambos os GUCs ao sair.
  perform pg_catalog.set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform pg_catalog.set_config('request.jwt.claims', pg_catalog.json_build_object('sub', p_user_id)::text, true);
  if private.can_write_own_content() and private.can_see_provider(p_provider_id) then
    insert into public.provider_claim_or_removal_requests (provider_id, action, requester_contact, note)
      values (p_provider_id, p_action, p_requester_contact, p_note);
  end if;
  perform pg_catalog.set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform pg_catalog.set_config('request.jwt.claims', coalesce(v_old_claims, ''), true);
exception when others then
  perform pg_catalog.set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform pg_catalog.set_config('request.jwt.claims', coalesce(v_old_claims, ''), true);
  raise;
end $$;
revoke all on function public.submit_provider_claim_or_removal(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.submit_provider_claim_or_removal(uuid,uuid,text,text,text) to service_role;
