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
create unique index provider_profiles_active_contact_phone_idx on public.provider_profiles (contact_phone) where contact_phone is not null and is_deleted = false;
grant select (instagram_handle, external_url, seed_referrals_count, listing_source, claimed_at) on public.provider_profiles to authenticated;
revoke select (secondary_phone) on public.provider_profiles from public, anon, authenticated;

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
revoke all on public.provider_claim_or_removal_requests from public, anon, authenticated;
grant select, insert, update on public.provider_claim_or_removal_requests to service_role;

-- Supressão privada: o importador e o procedimento de remoção compartilham o lock.
create table private.cold_start_suppressed_phones (
  phone_hash bytea primary key,
  created_at timestamptz not null default now()
);
alter table private.cold_start_suppressed_phones enable row level security;
alter table private.cold_start_suppressed_phones force row level security;
revoke all on private.cold_start_suppressed_phones from public, anon, authenticated, service_role;

create function public.import_cold_start_provider(
  p_phone text, p_secondary_phone text, p_display_name text, p_category public.provider_category,
  p_bio text, p_instagram_handle text, p_external_url text, p_seed_referrals_count integer,
  p_neighborhoods_served text[], p_locality_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_phone is null or p_phone !~ '^\+55[0-9]{10,11}$'
     or (p_secondary_phone is not null and p_secondary_phone !~ '^\+55[0-9]{10,11}$') then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(p_phone, coalesce(p_secondary_phone, p_phone)), 0));
  if p_secondary_phone is not null and p_secondary_phone <> p_phone then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(p_phone, p_secondary_phone), 0));
  end if;
  if exists (select 1 from private.cold_start_suppressed_phones where phone_hash = extensions.digest(p_phone, 'sha256'))
     or (p_secondary_phone is not null and exists (select 1 from private.cold_start_suppressed_phones where phone_hash = extensions.digest(p_secondary_phone, 'sha256')))
     or exists (select 1 from public.provider_profiles where not is_deleted and (contact_phone = p_phone or secondary_phone = p_phone or (p_secondary_phone is not null and (contact_phone = p_secondary_phone or secondary_phone = p_secondary_phone)))) then
    return null;
  end if;
  insert into public.provider_profiles (owner_user_id, contact_phone, secondary_phone, display_name, category, bio, instagram_handle, external_url, seed_referrals_count, neighborhoods_served, listing_source, contact_is_public)
  values (null, p_phone, p_secondary_phone, p_display_name, p_category, p_bio, p_instagram_handle, p_external_url, p_seed_referrals_count, coalesce(p_neighborhoods_served, '{}'), 'seed_whatsapp', true)
  on conflict (contact_phone) where contact_phone is not null and is_deleted = false do nothing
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
