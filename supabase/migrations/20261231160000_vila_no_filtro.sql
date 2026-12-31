-- F07 R27 / F02 R30 (docs/decisoes/0005): quais negócios moram na vila ou entregam nela.
--
-- A marca diz onde alguém mora numa vila militar, então nunca fica em coluna de
-- provider_profiles, que a cidade inteira lê. Só recebe linha quem declarou a mesma vila
-- como bairro no próprio perfil, na cidade atual, sem suspensão. Escrita só pela carga.
--
-- Provado em supabase/tests/vila-no-filtro.sql.

create table public.provider_village_marks (
  provider_id uuid primary key references public.provider_profiles (id) on delete cascade,
  locality_id uuid not null references public.localities (id) on delete restrict,
  -- O nome da vila como a entrada e o perfil gravam em profiles.neighborhood.
  village text not null check (char_length(village) between 2 and 80),
  relation text not null check (relation in ('lives', 'delivers')),
  created_at timestamptz not null default now()
);

comment on table public.provider_village_marks is
  'Negócio de quem mora na vila (lives) ou que entrega nela (delivers). Só lê quem tem a mesma vila como bairro no perfil; escrita só service_role.';

create index provider_village_marks_locality_idx
  on public.provider_village_marks (locality_id);

alter table public.provider_village_marks enable row level security;
alter table public.provider_village_marks force row level security;

revoke all on table public.provider_village_marks from public, anon, authenticated, service_role;
grant select on table public.provider_village_marks to authenticated;
grant select, insert, update, delete on table public.provider_village_marks to service_role;

-- Quem lê mora (por declaração) na vila da marca, na cidade dela.
create function private.declares_village(p_locality_id uuid, p_village text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.profiles p
      join public.locality_memberships m on m.user_id = p.user_id
     where p.user_id = (select auth.uid())
       and private.neighborhood_name_key(p.neighborhood) = private.neighborhood_name_key(p_village)
       and m.locality_id = p_locality_id
       and m.kind = 'current'
       and m.access = 'active'
       and not public.is_account_suspended(p.user_id)
       and not private.account_deletion_requested(p.user_id)
  );
$$;

-- O negócio está no ar para quem lê, e quem lê e o dono não se bloquearam.
create function private.village_mark_provider_visible(p_provider_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_see_provider(p_provider_id)
     and not private.provider_hidden_by_report(p_provider_id)
     and exists (
       select 1
         from public.provider_profiles p
        where p.id = p_provider_id
          and not p.is_deleted
          and not exists (
            select 1
              from public.dm_blocks b
             where (b.blocker_user_id = (select auth.uid()) and b.blocked_user_id = p.owner_user_id)
                or (b.blocker_user_id = p.owner_user_id and b.blocked_user_id = (select auth.uid()))
          )
     );
$$;

revoke all on function private.declares_village(uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function private.village_mark_provider_visible(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.declares_village(uuid, text) to authenticated;
grant execute on function private.village_mark_provider_visible(uuid) to authenticated;

create policy provider_village_marks_select_resident
on public.provider_village_marks
for select
to authenticated
using (
  private.declares_village(locality_id, village)
  and private.village_mark_provider_visible(provider_id)
);

-- Negócio removido não deixa para trás o registro de onde a pessoa mora.
create function private.drop_village_mark_of_deleted_provider()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.provider_village_marks where provider_id = new.id;
  return null;
end;
$$;

revoke all on function private.drop_village_mark_of_deleted_provider()
  from public, anon, authenticated, service_role;

create trigger provider_profiles_drop_village_mark
  after update of is_deleted on public.provider_profiles
  for each row
  when (new.is_deleted and not old.is_deleted)
  execute function private.drop_village_mark_of_deleted_provider();
