create table private.member_confirmations (
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null check (method in ('document', 'work_email')),
  confirmed_at timestamptz not null default now(),
  primary key (user_id, method)
);
alter table private.member_confirmations enable row level security;
alter table private.member_confirmations force row level security;
revoke all on private.member_confirmations from public, anon, authenticated;
grant all on private.member_confirmations to service_role;

insert into private.member_confirmations (user_id, method, confirmed_at)
select distinct on (o.user_id) o.user_id, 'document', coalesce(d.reviewed_at, now())
from private.verification_outcomes o
join private.verification_documents d on d.user_id = o.user_id
where o.status = 'verified' and d.review_status = 'approved'
order by o.user_id, d.reviewed_at desc;

create function private.access_level(p_user_id uuid)
returns integer language sql stable security definer set search_path = ''
as $$
  select coalesce(max(case when o.status = 'verified' then
    case when exists (select 1 from private.member_confirmations c where c.user_id = o.user_id)
      then 2 else 1 end
    else 0 end), 0)::integer
  from private.verification_outcomes o
  where o.user_id = p_user_id
     or o.user_id = (select l.holder_user_id from private.family_account_links l where l.family_user_id = p_user_id);
$$;
revoke all on function private.access_level(uuid) from public, anon, authenticated;
grant execute on function private.access_level(uuid) to service_role;

create function private.has_level_two()
returns boolean language sql stable security definer set search_path = ''
as $$ select private.access_level(auth.uid()) = 2; $$;
revoke all on function private.has_level_two() from public, anon, authenticated;
grant execute on function private.has_level_two() to authenticated, service_role;

create function public.my_access_level()
returns integer language sql stable security definer set search_path = ''
as $$ select private.access_level(auth.uid()); $$;
revoke all on function public.my_access_level() from public, anon, authenticated;
grant execute on function public.my_access_level() to authenticated;

create function public.read_access_level(p_user_id uuid)
returns integer language sql stable security definer set search_path = ''
as $$ select private.access_level(p_user_id); $$;
revoke all on function public.read_access_level(uuid) from public, anon, authenticated;
grant execute on function public.read_access_level(uuid) to service_role;
