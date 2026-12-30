-- F04: "Útil" na resposta. Decisão do dono de 26/12/2026, em docs/decisoes/0003,
-- no lugar da D4 do ADR-20260909-resposta-que-resolveu.
--
-- Só o número sai do banco: cada pessoa lê apenas a própria marca, e o total vem
-- de uma função que não devolve quem marcou, nem para quem respondeu.
--
-- Provado em supabase/tests/reply-useful.sql.

create table public.recommendation_reply_useful (
  user_id uuid not null references auth.users (id) on delete cascade,
  reply_id uuid not null references public.recommendation_replies (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, reply_id)
);

create index recommendation_reply_useful_reply_idx
  on public.recommendation_reply_useful (reply_id);

alter table public.recommendation_reply_useful enable row level security;
alter table public.recommendation_reply_useful force row level security;
revoke all on table public.recommendation_reply_useful
  from public, anon, authenticated, service_role;
grant select, insert, delete on table public.recommendation_reply_useful to authenticated;

-- Quem marca é quem poderia responder, menos a autoria da resposta. Quem bloqueou
-- a autoria também não marca. O contrário não é recusado: a recusa contaria à
-- pessoa que ela foi bloqueada.
create function private.can_mark_reply_useful(p_reply_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.recommendation_replies y
    join public.recommendation_requests q on q.id = y.request_id
    where y.id = p_reply_id
      and not y.is_deleted
      and not q.is_deleted
      and y.author_id <> (select auth.uid())
      and (
        (q.locality_id is not null and private.is_active_locality_member(q.locality_id))
        or (q.group_id is not null and private.is_group_member(q.group_id))
      )
      and not exists (
        select 1 from public.dm_blocks b
        where b.blocker_user_id = (select auth.uid())
          and b.blocked_user_id = y.author_id
      )
  )
  and not public.is_account_suspended((select auth.uid()))
  and not private.account_deletion_requested((select auth.uid()));
$$;

revoke all on function private.can_mark_reply_useful(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.can_mark_reply_useful(uuid) to authenticated;

create policy recommendation_reply_useful_select_own
on public.recommendation_reply_useful
for select
to authenticated
using (user_id = (select auth.uid()));

create policy recommendation_reply_useful_insert_own
on public.recommendation_reply_useful
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and private.can_mark_reply_useful(reply_id)
);

create policy recommendation_reply_useful_delete_own
on public.recommendation_reply_useful
for delete
to authenticated
using (user_id = (select auth.uid()));

-- O total de cada resposta, a marca de quem lê e se ela pode marcar. A porta é a
-- de list_question_replies. O bloqueio não muda o número: a diferença diria quem
-- marcou. Resposta removida não volta e conta em exclusão não conta.
create function public.list_reply_useful(p_request_id uuid)
returns table (reply_id uuid, total integer, mine boolean, can_mark boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select y.id,
    (
      select count(*) from public.recommendation_reply_useful u
      where u.reply_id = y.id and not private.account_deletion_requested(u.user_id)
    )::integer,
    exists (
      select 1 from public.recommendation_reply_useful u
      where u.reply_id = y.id and u.user_id = (select auth.uid())
    ),
    private.can_mark_reply_useful(y.id)
  from public.recommendation_replies y
  join public.recommendation_requests q on q.id = y.request_id
  where q.id = p_request_id
    and not q.is_deleted
    and not y.is_deleted
    and (select auth.uid()) is not null
    and (
      q.author_id = (select auth.uid())
      or (q.locality_id is not null and private.can_see_locality_recommendation(q.locality_id))
      or (q.group_id is not null and private.is_group_member(q.group_id))
    );
$$;

comment on function public.list_reply_useful(uuid) is
  'Quantas pessoas marcaram cada resposta como útil. Só o número: nunca quem.';

revoke all on function public.list_reply_useful(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.list_reply_useful(uuid) to authenticated;

-- A exclusão da conta não apaga a linha do Auth na hora, então o cascade não
-- basta. Mesmo gancho de purge_group_preferences (20261106221652).
create function private.purge_reply_useful()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.recommendation_reply_useful where user_id = new.user_id;
  return new;
end;
$$;

revoke all on function private.purge_reply_useful()
  from public, anon, authenticated, service_role;

create trigger purge_reply_useful_after_account
after update of finalized_at on public.account_deletion_requests
for each row
when (old.finalized_at is null and new.finalized_at is not null)
execute function private.purge_reply_useful();
