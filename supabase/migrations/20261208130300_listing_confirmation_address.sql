create policy listings_level_two_insert on public.listings as restrictive
  for insert to authenticated with check ((select private.has_level_two()));

create function private.enforce_listing_level_two()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and (tg_op = 'INSERT' or (new.status = 'active' and old.status is distinct from new.status))
     and not private.has_level_two() then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_listing_level_two() from public, anon, authenticated;
create trigger listings_level_two before insert or update of status on public.listings
  for each row execute function private.enforce_listing_level_two();

revoke select (address) on public.listings from public, anon, authenticated;
create function public.read_listing_address(p_listing_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select l.address from public.listings l
  where l.id = p_listing_id and (
    l.owner_user_id = auth.uid()
    or (private.has_level_two() and l.localizacao_publica = 'exata'
        and private.can_read_listing(l.id)
        and (l.locality_id is null or private.is_locality_member(l.locality_id)))
  );
$$;
revoke all on function public.read_listing_address(uuid) from public, anon, authenticated;
grant execute on function public.read_listing_address(uuid) to authenticated;
