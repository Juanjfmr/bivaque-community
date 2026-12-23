-- F12: Minha Mudança guardada no servidor, uma linha por pessoa.
--
-- O estado do guia de chegada (mês previsto, passos feitos e passos dispensados)
-- acompanha a pessoa entre celular e computador. É dado pessoal: cada linha só
-- existe para o dono; nenhum outro membro, nem anon, lê ou grava.
--
-- As operações de passo são funções atômicas por passo (com search_path = ''):
-- duas abas ou aparelhos em paralelo atualizam o mesmo array sem apagar a marca
-- um do outro. Trocar o mês é outra operação. A purga da conta conhece a
-- tabela, porque o GoTrue apaga auth.users em soft delete e o cascade da FK não
-- dispara.

create function private.moving_plan_steps_valid(p_steps text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_steps is not null
    and cardinality(p_steps) <= 40
    and coalesce((
      select bool_and(s is not null and s ~ '^[a-z0-9-]{1,40}$')
      from unnest(p_steps) s
    ), true)
    and (select count(distinct s) from unnest(p_steps) s) = cardinality(p_steps);
$$;
revoke all on function private.moving_plan_steps_valid(text[]) from public, anon;
grant execute on function private.moving_plan_steps_valid(text[]) to authenticated, service_role;

create table public.moving_plans (
  profile_id uuid primary key references auth.users (id) on delete cascade,
  month text,
  done text[] not null default '{}',
  dismissed text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint moving_plans_month_format
    check (month is null or month ~ '^(0[1-9]|1[0-2])/[0-9]{4}$'),
  constraint moving_plans_done_valid check (private.moving_plan_steps_valid(done)),
  constraint moving_plans_dismissed_valid check (private.moving_plan_steps_valid(dismissed))
);

comment on table public.moving_plans is
  'Minha Mudança: mês previsto, passos feitos e passos dispensados de uma pessoa. Dado pessoal; só o dono lê e grava.';
comment on column public.moving_plans.month is
  'Mês previsto da chegada, MM/AAAA. Nulo quando a pessoa não informou ou tirou a data.';

alter table public.moving_plans enable row level security;
alter table public.moving_plans force row level security;

revoke all on table public.moving_plans from public, anon, authenticated, service_role;

-- Grants mínimos por coluna: o cliente lê o próprio plano e só pode inserir a
-- própria linha; mês direto e, principalmente, os arrays de passos só mudam
-- pelas funções atômicas (o UPDATE de `done`/`dismissed` não tem grant).
grant select (profile_id, month, done, dismissed, updated_at) on table public.moving_plans
  to authenticated;
grant insert (profile_id, month) on table public.moving_plans to authenticated;
grant update (month) on table public.moving_plans to authenticated;

create policy moving_plans_select_own
on public.moving_plans
for select
to authenticated
using (profile_id = (select auth.uid()));

create policy moving_plans_insert_own
on public.moving_plans
for insert
to authenticated
with check (
  profile_id = (select auth.uid())
  and (select private.can_write_own_content())
);

create policy moving_plans_update_own
on public.moving_plans
for update
to authenticated
using (
  profile_id = (select auth.uid())
  and (select private.can_write_own_content())
)
with check (
  profile_id = (select auth.uid())
  and (select private.can_write_own_content())
);

-- Mês dentro da janela aceita: de 1 ano atrás a 2 anos à frente, no fuso de
-- Brasília (o mesmo das notas e do mês dos anúncios).
create function private.moving_plan_month_valid(p_month text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_now integer;
  v_target integer;
begin
  if p_month is null or p_month !~ '^(0[1-9]|1[0-2])/[0-9]{4}$' then
    return false;
  end if;
  v_now := extract(year from (now() at time zone 'America/Sao_Paulo'))::integer * 12
    + extract(month from (now() at time zone 'America/Sao_Paulo'))::integer;
  v_target := pg_catalog.substr(p_month, 4, 4)::integer * 12
    + pg_catalog.substr(p_month, 1, 2)::integer;
  return v_target between v_now - 12 and v_now + 24;
end;
$$;
revoke all on function private.moving_plan_month_valid(text) from public, anon;
grant execute on function private.moving_plan_month_valid(text) to authenticated, service_role;

-- A janela vale também para a escrita direta na tabela (Data API): mesmo
-- caminho de validação da função atômica de mês.
create function private.moving_plans_check_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.month is not null and not private.moving_plan_month_valid(new.month) then
    raise exception 'invalid moving month' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.moving_plans_check_month() from public, anon;
grant execute on function private.moving_plans_check_month() to authenticated, service_role;

create trigger moving_plans_check_month
before insert or update of month on public.moving_plans
for each row execute function private.moving_plans_check_month();

-- Trocar (ou tirar) o mês é uma operação separada dos passos.
create function public.moving_plan_set_month(p_month text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;
  if p_month is not null and not private.moving_plan_month_valid(p_month) then
    raise exception 'invalid moving month' using errcode = '22023';
  end if;

  insert into public.moving_plans (profile_id, month)
  values (v_uid, p_month)
  on conflict (profile_id) do update
    set month = excluded.month,
        updated_at = now();
end;
$$;
revoke all on function public.moving_plan_set_month(text)
  from public, anon, authenticated, service_role;
grant execute on function public.moving_plan_set_month(text) to authenticated;

-- Marcar, desmarcar, dispensar ou restaurar um passo. A linha é travada por
-- FOR UPDATE: a operação de outra aba espera a vez e aplica a sua marca sobre
-- o estado já gravado, então nenhuma das duas apaga a outra. Repetir a mesma
-- operação não muda nada (idempotente).
create function public.moving_plan_set_step(p_step text, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_done text[];
  v_dismissed text[];
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;
  if p_step is null or p_step !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'invalid moving step' using errcode = '22023';
  end if;
  if p_state is null or p_state not in ('feito', 'a-fazer', 'dispensado') then
    raise exception 'invalid moving step state' using errcode = '22023';
  end if;

  -- A primeira marca cria a linha já com o mês da chegada declarada na entrada:
  -- sem isso, marcar um passo faria a pessoa perder o mês que via na tela.
  insert into public.moving_plans (profile_id, month)
  values (
    v_uid,
    (
      select to_char(m.arrival_date, 'MM/YYYY')
        from public.member_entry_moments m
       where m.user_id = v_uid
         and private.moving_plan_month_valid(to_char(m.arrival_date, 'MM/YYYY'))
    )
  )
  on conflict (profile_id) do nothing;

  select done, dismissed
    into v_done, v_dismissed
    from public.moving_plans
   where profile_id = v_uid
   for update;

  v_done := array_remove(coalesce(v_done, '{}'), p_step);
  v_dismissed := array_remove(coalesce(v_dismissed, '{}'), p_step);

  if p_state = 'feito' then
    if not p_step = any(v_done) then
      if cardinality(v_done) >= 40 then
        raise exception 'too many moving steps' using errcode = '54000';
      end if;
      v_done := array_append(v_done, p_step);
    end if;
  elsif p_state = 'dispensado' then
    if not p_step = any(v_dismissed) then
      if cardinality(v_dismissed) >= 40 then
        raise exception 'too many dismissed moving steps' using errcode = '54000';
      end if;
      v_dismissed := array_append(v_dismissed, p_step);
    end if;
  end if;

  update public.moving_plans
     set done = v_done,
         dismissed = v_dismissed,
         updated_at = now()
   where profile_id = v_uid;
end;
$$;
revoke all on function public.moving_plan_set_step(text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.moving_plan_set_step(text, text) to authenticated;

-- A purga da conta conhece a tabela. Cópia da definição vigente
-- (20261223090000_provider_suggestions_hardening) com uma linha a mais; o resto
-- é linha por linha o mesmo corpo.
create or replace function public.finalize_account_deletion(
  p_user_id uuid,
  p_error text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due_at timestamptz;
  v_finalized_at timestamptz;
begin
  select due_at, finalized_at into v_due_at, v_finalized_at
  from public.account_deletion_requests
  where user_id = p_user_id
  for update;

  if not found then
    return 'not_found';
  end if;

  if v_finalized_at is not null then
    return 'already_purged';
  end if;

  if p_error is not null then
    update public.account_deletion_requests
       set purge_last_error = left(p_error, 500)
     where user_id = p_user_id;
    return 'failed';
  end if;

  if v_due_at > now() then
    return 'not_due';
  end if;

  delete from private.verification_documents where user_id = p_user_id;

  update public.profiles
     set bio = null,
         neighborhood = null,
         cep = null,
         latitude = null,
         longitude = null,
         consent_version = 0,
         consented_at = null,
         updated_at = now()
   where user_id = p_user_id;

  update public.listings
     set cep = null,
         latitude = null,
         longitude = null,
         localizacao_publica = null
   where owner_user_id = p_user_id;

  update public.service_requests
     set cep = null,
         latitude = null,
         longitude = null,
         region = null
   where requester_user_id = p_user_id;

  delete from public.profile_affiliations where user_id = p_user_id;
  delete from public.profile_suspensions where user_id = p_user_id;
  delete from public.consent_acceptances where user_id = p_user_id;
  delete from public.notification_preferences where user_id = p_user_id;
  delete from public.notification_channel_preferences where user_id = p_user_id;
  delete from public.push_subscriptions where user_id = p_user_id;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('cold-start-provider-import', 0)
  );
  delete from private.provider_suggestions where author_user_id = p_user_id;
  delete from public.notifications where recipient_user_id = p_user_id;

  delete from public.dm_read_states where user_id = p_user_id;
  delete from public.dm_blocks
   where blocker_user_id = p_user_id or blocked_user_id = p_user_id;
  delete from public.post_saves where user_id = p_user_id;
  delete from public.post_reactions where user_id = p_user_id;
  delete from public.post_follows where user_id = p_user_id;
  delete from public.listing_saves where user_id = p_user_id;
  delete from public.listing_alerts where owner_user_id = p_user_id;
  delete from public.recommendation_saves where user_id = p_user_id;
  delete from public.user_group_interests where user_id = p_user_id;
  delete from public.event_rsvps where user_id = p_user_id;

  delete from public.hidden_questions where user_id = p_user_id;

  delete from public.member_entry_moments where user_id = p_user_id;

  delete from public.entry_progress where user_id = p_user_id;

  delete from public.entry_commitments where user_id = p_user_id;

  delete from public.moving_plans where profile_id = p_user_id;

  delete from public.outbox o
   where o.type = 'support_answered'
     and exists (
       select 1
       from public.support_tickets t
       where t.user_id = p_user_id
         and t.id::text = o.payload ->> 'ticket_id'
     );

  delete from public.support_tickets where user_id = p_user_id;

  update public.support_tickets
     set answered_by = null
   where answered_by = p_user_id;

  delete from public.community_memberships cm
   where cm.user_id = p_user_id
     and not exists (
       select 1 from public.communities c
       where c.id = cm.community_id and c.owner_user_id = p_user_id
     );

  delete from public.group_memberships gm
   where gm.user_id = p_user_id
     and not exists (
       select 1 from public.groups g
       where g.id = gm.group_id and g.owner_user_id = p_user_id
     );

  delete from public.locality_memberships where user_id = p_user_id;

  update public.operators
     set revoked_at = coalesce(revoked_at, now())
   where auth_user_id = p_user_id
     and revoked_at is null;

  update public.arrival_guide_entries set reviewed_by = null where reviewed_by = p_user_id;
  update public.reports set resolved_by = null where resolved_by = p_user_id;

  delete from private.family_invitations
   where inviter_user_id = p_user_id or accepted_by_user_id = p_user_id;

  perform private.lock_provider_referral_family(p_user_id);
  delete from public.provider_referrals
   where author_user_id = p_user_id and not (note_hidden or removed);
  update public.provider_referrals
     set body = null
   where author_user_id = p_user_id and (note_hidden or removed) and body is not null;

  update public.account_deletion_requests
     set finalized_at = now(),
         purge_last_error = null
   where user_id = p_user_id;

  return 'purged';
end;
$$;
