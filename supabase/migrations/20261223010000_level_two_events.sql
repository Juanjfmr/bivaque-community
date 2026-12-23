-- Nível 2 para eventos: criar e editar exige confirmação de nível 2; o local
-- (`venue`) fica restrito a quem organiza e ao nível 2.

create function private.level_two_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or private.has_level_two() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  if new.title is distinct from old.title
     or new.description is distinct from old.description
     or new.venue is distinct from old.venue
     or new.starts_at is distinct from old.starts_at
     or new.ends_at is distinct from old.ends_at
     or new.cover_path is distinct from old.cover_path
     or new.community_id is distinct from old.community_id
     or new.group_id is distinct from old.group_id
     or new.locality_id is distinct from old.locality_id
     or new.recurrence_type is distinct from old.recurrence_type
     or new.recurrence_weekday is distinct from old.recurrence_weekday
     or new.recurrence_ordinal is distinct from old.recurrence_ordinal
     or new.recurrence_day_of_month is distinct from old.recurrence_day_of_month
  then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  if new.status is distinct from old.status
     and not (
       old.status::text = 'upcoming'
       and new.status::text in ('cancelled', 'completed')
     ) then
    raise exception 'level_two_required' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.level_two_events() from public, anon, authenticated, service_role;

create trigger a_level_two_events
before insert or update on public.events
for each row execute function private.level_two_events();

-- O local sai do SELECT direto da sessão; as outras colunas continuam legíveis.
revoke select on table public.events from authenticated;
grant select (
  id, organizer_id, locality_id, group_id, title, description, starts_at, ends_at,
  status, created_at, updated_at, community_id, recurrence_type, recurrence_weekday,
  recurrence_ordinal, recurrence_day_of_month, last_reminder_sent_for, cover_path
) on table public.events to authenticated;

create function private.event_venue(p_event_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select e.venue
  from public.events e
  where e.id = p_event_id
    and (e.organizer_id = auth.uid() or private.has_level_two());
$$;
revoke all on function private.event_venue(uuid) from public, anon;
grant execute on function private.event_venue(uuid) to authenticated;

create function public.read_event_venues(p_event_ids uuid[])
returns table (event_id uuid, venue text)
language sql
stable
security invoker
set search_path = ''
as $$
  -- Security invoker de propósito: a RLS de public.events decide quais eventos
  -- a sessão alcança; security definer exporia evento fora do alcance.
  select e.id, private.event_venue(e.id)
  from public.events e
  where e.id = any (p_event_ids[1:100]);
$$;
revoke all on function public.read_event_venues(uuid[]) from public, anon;
grant execute on function public.read_event_venues(uuid[]) to authenticated;
