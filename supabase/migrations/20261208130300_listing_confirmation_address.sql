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
        and private.can_read_listing(l.id))
  );
$$;
revoke all on function public.read_listing_address(uuid) from public, anon, authenticated;
grant execute on function public.read_listing_address(uuid) to authenticated;

create or replace function public.settle_account_possessions(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_successor uuid;
  v_operations uuid;
  v_community uuid;
  v_group uuid;
begin
  select o.auth_user_id
    into v_operations
    from public.operators o
   where o.revoked_at is null
   order by o.granted_at
   limit 1;

  for v_community in
    select c.id
      from public.communities c
     where c.owner_user_id = p_user_id
       and c.is_deleted = false
  loop
    select m.user_id
      into v_successor
      from public.community_memberships m
     where m.community_id = v_community
       and m.role = 'moderator'
       and m.status = 'approved'
       and m.user_id <> p_user_id
     order by m.joined_at
     limit 1;

    update public.communities
       set owner_user_id = coalesce(v_successor, v_operations, p_user_id)
     where id = v_community;

    v_successor := null;
  end loop;

  for v_group in
    select g.id from public.groups g where g.owner_user_id = p_user_id
  loop
    select m.user_id
      into v_successor
      from public.group_memberships m
     where m.group_id = v_group
       and m.role = 'moderator'
       and m.status = 'approved'
       and m.user_id <> p_user_id
     order by m.joined_at
     limit 1;

    update public.groups
       set owner_user_id = coalesce(v_successor, v_operations, p_user_id)
     where id = v_group;

    v_successor := null;
  end loop;

  perform set_config('bivaque.listing_transition', 'on', true);
  update public.listings
     set status = 'closed',
         closed_at = now(),
         updated_at = now()
   where owner_user_id = p_user_id
     and status <> 'closed';
  perform set_config('bivaque.listing_transition', '', true);

  update public.provider_accounts
     set revoked_at = now(),
         revoked_by = null
   where auth_user_id = p_user_id
     and revoked_at is null;

  -- 4. Pedidos de servico abertos: cancelam, e a OUTRA PONTA e avisada.
  --
  -- A notificacao nasce das linhas realmente canceladas (CTE), nao de uma
  -- segunda varredura: se nada casar, ninguem e avisado. O destinatario e quem
  -- NAO foi purgado. O CASE cobre as duas posicoes: pedinte e prestador.
  with cancelados as (
    update public.service_requests
       set status = 'cancelled',
           updated_at = now()
     where (requester_user_id = p_user_id or provider_user_id = p_user_id)
       and status in ('open', 'in_conversation')
    returning id, requester_user_id, provider_user_id
  )
  insert into public.notifications (
    recipient_user_id, actor_user_id, type, action, target_type, target_id
  )
  select
    case
      when c.requester_user_id = p_user_id then c.provider_user_id
      else c.requester_user_id
    end,
    null,
    'service_request',
    'cancelled_counterpart_left',
    'service_request',
    c.id
  from cancelados c;

  delete from private.member_confirmations where user_id = p_user_id;
end;
$$;
