create or replace function public.submit_provider_claim_or_removal(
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
  if p_action = 'claim' and private.access_level(p_user_id) < 2 then
    raise exception 'level_two_required' using errcode = '42501';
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

create or replace function private.level_two_groups() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.has_level_two() then return new; end if;
  if tg_op = 'INSERT' then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  if new.name is distinct from old.name or new.description is distinct from old.description
    or new.visibility is distinct from old.visibility or new.rules is distinct from old.rules
    or (new.pinned_post_id is not null and new.pinned_post_id is distinct from old.pinned_post_id) then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger a_level_two_groups before insert or update on public.groups
for each row execute function private.level_two_groups();

create or replace function private.level_two_group_memberships() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.has_level_two() then return new; end if;
  if new.user_id <> auth.uid() and ((old.status = 'pending' and new.status = 'approved' and new.role <> 'owner')
    or (new.role = 'moderator' and old.role is distinct from new.role)) then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger a_level_two_group_memberships before update on public.group_memberships
for each row execute function private.level_two_group_memberships();

create or replace function private.level_two_post_photos() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_photos text[] := '{}'::text[];
begin
  if auth.uid() is null or private.has_level_two() then return new; end if;
  if tg_op = 'UPDATE' then
    old_photos := coalesce(old.photo_paths, '{}'::text[]) || array[old.photo_path];
  end if;
  if (new.photo_path is not null and not (new.photo_path = any(array_remove(old_photos, null))))
    or exists (select 1 from unnest(coalesce(new.photo_paths, '{}'::text[])) as p(path)
      where p.path is not null and not (p.path = any(array_remove(old_photos, null)))) then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger a_level_two_post_photos before insert or update on public.posts
for each row execute function private.level_two_post_photos();

create or replace function private.level_two_listing_photos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.has_level_two() then return new; end if;
  if tg_op = 'INSERT' then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  if new.path is distinct from old.path or new.listing_id is distinct from old.listing_id then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger a_level_two_listing_photos before insert or update on public.listing_photos
for each row execute function private.level_two_listing_photos();

create or replace function private.level_two_business() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.has_level_two() then return new; end if;
  if private.is_provider_account(auth.uid()) then return new; end if;
  if tg_op = 'UPDATE' then
    if new is not distinct from old then return new; end if;
    if tg_table_name = 'provider_catalog_items' and new.photo_path is null
      and (pg_catalog.to_jsonb(new) - 'photo_path') = (pg_catalog.to_jsonb(old) - 'photo_path') then
      return new;
    end if;
    if tg_table_name = 'provider_profiles' then
      if (new.is_deleted is not distinct from old.is_deleted or (new.is_deleted = true and old.is_deleted = false))
        and (pg_catalog.to_jsonb(new) - 'is_deleted' - 'updated_at') = (pg_catalog.to_jsonb(old) - 'is_deleted' - 'updated_at') then
        return new;
      end if;
    end if;
  end if;
  raise exception 'level_two_required' using errcode = '42501';
end $$;
create trigger a_level_two_business before insert or update on public.provider_profiles
for each row execute function private.level_two_business();
create trigger a_level_two_business before insert or update on public.provider_catalog_items
for each row execute function private.level_two_business();
create trigger a_level_two_business before insert or update on public.provider_portfolio_photos
for each row execute function private.level_two_business();

revoke execute on function private.level_two_groups(), private.level_two_group_memberships(),
  private.level_two_post_photos(), private.level_two_listing_photos(), private.level_two_business()
  from public, anon, authenticated, service_role;

create or replace function private.level_two_service_request_photos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.has_level_two() or private.is_provider_account(auth.uid()) then
    return new;
  end if;
  raise exception 'level_two_required' using errcode = '42501';
end $$;
create trigger a_level_two_service_request_photos before insert on public.service_request_photos
for each row execute function private.level_two_service_request_photos();
revoke execute on function private.level_two_service_request_photos() from public, anon, authenticated, service_role;

create or replace function public.create_member_business_page(
  p_display_name text,
  p_category public.provider_category,
  p_bio text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_locality_id uuid;
  v_provider_id uuid;
begin
  if v_user_id is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;

  if not private.has_level_two() and not private.is_provider_account(v_user_id) then
    raise exception 'level_two_required' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.provider_accounts pa where pa.auth_user_id = v_user_id
  ) then
    raise exception 'civil provider accounts use the existing profile flow'
      using errcode = '42501';
  end if;

  select lm.locality_id
    into v_locality_id
    from public.locality_memberships lm
   where lm.user_id = v_user_id
     and lm.kind = 'current'
     and lm.access = 'active'
    for update;

  if v_locality_id is null then
    raise exception 'an active current locality membership is required'
      using errcode = '42501';
  end if;

  if p_display_name is null
     or char_length(btrim(p_display_name)) not between 2 and 80
     or p_category is null
     or (p_bio is not null and char_length(btrim(p_bio)) not between 1 and 800)
  then
    raise exception 'invalid business profile fields' using errcode = '22023';
  end if;

  select p.id into v_provider_id
    from public.provider_profiles p
   where p.owner_user_id = v_user_id;

  if v_provider_id is not null then
    perform private.move_member_business_reach(v_user_id, v_locality_id);
    insert into public.provider_reach (provider_id, scope_type, scope_id, source, active)
    select v_provider_id, 'locality', v_locality_id, 'free', true
     where not exists (
       select 1 from public.provider_reach r
        where r.provider_id = v_provider_id
          and r.scope_type = 'locality'
          and r.source = 'free'
     );
    return v_provider_id;
  end if;

  insert into public.provider_profiles (
    owner_user_id, display_name, category, bio
  ) values (
    v_user_id,
    btrim(p_display_name),
    p_category,
    nullif(btrim(p_bio), '')
  )
  returning id into v_provider_id;

  insert into public.provider_reach (provider_id, scope_type, scope_id, source, active)
  values (v_provider_id, 'locality', v_locality_id, 'free', true);

  return v_provider_id;
end;
$$;
