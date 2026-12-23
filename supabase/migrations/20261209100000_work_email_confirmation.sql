create table private.work_email_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0)
);
create table private.work_email_claims (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_hash text not null unique check (email_hash ~ '^[0-9a-f]{64}$'),
  claimed_at timestamptz not null default now()
);
create table private.work_email_sends (
  user_id uuid not null references auth.users(id) on delete cascade,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  ip_hash text check (ip_hash ~ '^[0-9a-f]{64}$'),
  sent_at timestamptz not null default now()
);
alter table private.work_email_codes enable row level security;
alter table private.work_email_codes force row level security;
alter table private.work_email_claims enable row level security;
alter table private.work_email_claims force row level security;
alter table private.work_email_sends enable row level security;
alter table private.work_email_sends force row level security;
revoke all on private.work_email_codes, private.work_email_claims, private.work_email_sends from public, anon, authenticated;
grant all on private.work_email_codes, private.work_email_claims, private.work_email_sends to service_role;

create function private.work_email_send_gate(p_user_id uuid, p_email_hash text, p_ip_hash text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_wait integer := 0; v_until timestamptz;
begin
  -- Uma trava global serializa as cotas e a limpeza.
  perform pg_advisory_xact_lock(hashtextextended('work_email_send_gate', 0));
  delete from private.work_email_sends where sent_at <= now() - interval '1 day';
  select max(t) into v_until from (
    select max(sent_at) + interval '60 seconds' as t from private.work_email_sends where user_id = p_user_id
    union all
    select min(sent_at) + interval '1 hour' from private.work_email_sends where user_id = p_user_id and sent_at > now() - interval '1 hour' having count(*) >= 5
    union all
    select min(sent_at) + interval '1 day' from private.work_email_sends where user_id = p_user_id having count(*) >= 10
    union all
    select min(sent_at) + interval '1 hour' from private.work_email_sends where email_hash = p_email_hash and sent_at > now() - interval '1 hour' having count(*) >= 5
    union all
    select min(sent_at) + interval '1 day' from private.work_email_sends where email_hash = p_email_hash having count(*) >= 10
    union all
    select min(sent_at) + interval '1 hour' from private.work_email_sends where p_ip_hash is not null and ip_hash = p_ip_hash and sent_at > now() - interval '1 hour' having count(*) >= 20
  ) limites;
  v_wait := greatest(0, ceil(extract(epoch from (v_until - now())))::integer);
  if v_wait > 0 then return v_wait; end if;
  insert into private.work_email_sends(user_id, email_hash, ip_hash) values (p_user_id, p_email_hash, p_ip_hash);
  return 0;
end; $$;
revoke all on function private.work_email_send_gate(uuid, text, text) from public, anon, authenticated;
grant execute on function private.work_email_send_gate(uuid, text, text) to service_role;

create function public.work_email_begin(p_user_id uuid, p_email_hash text, p_code_hash text, p_ip_hash text default null)
returns table(wait_seconds integer, address_taken boolean) language plpgsql security definer set search_path = '' as $$
declare v_wait integer; v_taken boolean;
begin
  if private.account_deletion_requested(p_user_id) or not exists (select 1 from auth.users where id = p_user_id and deleted_at is null) then raise exception 'not eligible' using errcode = '22023'; end if;
  if exists (select 1 from private.family_account_links where family_user_id = p_user_id) then raise exception 'family account' using errcode = '22023'; end if;
  if not exists (select 1 from private.verification_outcomes where user_id = p_user_id and status = 'verified') then raise exception 'not eligible' using errcode = '22023'; end if;
  if exists (select 1 from private.member_confirmations where user_id = p_user_id) then raise exception 'already confirmed' using errcode = '22023'; end if;
  v_wait := private.work_email_send_gate(p_user_id, p_email_hash, p_ip_hash);
  if v_wait > 0 then return query select v_wait, false; return; end if;
  select exists (select 1 from private.work_email_claims where email_hash = p_email_hash and user_id <> p_user_id) into v_taken;
  delete from private.work_email_codes where user_id = p_user_id;
  if not v_taken then
    insert into private.work_email_codes(user_id, email_hash, code_hash, expires_at) values (p_user_id, p_email_hash, p_code_hash, now() + interval '10 minutes');
  end if;
  return query select 0, v_taken;
end; $$;

create function public.work_email_confirm(p_user_id uuid, p_code_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_code private.work_email_codes;
begin
  select * into v_code from private.work_email_codes where user_id = p_user_id for update;
  if not found or v_code.expires_at <= now() or v_code.attempts >= 5 then return 'invalid'; end if;
  update private.work_email_codes set attempts = attempts + 1 where user_id = p_user_id;
  if v_code.code_hash <> p_code_hash or p_code_hash is null
     or not exists (select 1 from private.verification_outcomes where user_id = p_user_id and status = 'verified')
     or private.account_deletion_requested(p_user_id)
     or not exists (select 1 from auth.users where id = p_user_id and deleted_at is null)
     or exists (select 1 from private.family_account_links where family_user_id = p_user_id) then return 'invalid'; end if;
  begin
    insert into private.work_email_claims(user_id, email_hash) values (p_user_id, v_code.email_hash);
  exception when unique_violation then return 'invalid'; end;
  insert into private.member_confirmations(user_id, method) values (p_user_id, 'work_email') on conflict do nothing;
  delete from private.work_email_codes where user_id = p_user_id;
  return 'confirmed';
end; $$;
create function public.work_email_discard(p_user_id uuid, p_code_hash text)
returns void language sql security definer set search_path = '' as $$
  delete from private.work_email_codes where user_id = p_user_id and code_hash = p_code_hash;
$$;
revoke all on function public.work_email_begin(uuid, text, text, text), public.work_email_confirm(uuid, text), public.work_email_discard(uuid, text) from public, anon, authenticated;
grant execute on function public.work_email_begin(uuid, text, text, text), public.work_email_confirm(uuid, text), public.work_email_discard(uuid, text) to service_role;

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

  delete from private.work_email_codes where user_id = p_user_id;
  delete from private.work_email_claims where user_id = p_user_id;
  delete from private.work_email_sends where user_id = p_user_id;
  delete from private.member_confirmations where user_id = p_user_id;
end;
$$;
