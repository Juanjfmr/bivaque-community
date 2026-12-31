-- Lembretes (F09 R14, F10 R7): três avisos que o próprio Bivaque manda à pessoa.
--
--   1. "Deu certo com X?": ela chamou um negócio ontem ou antes e não respondeu.
--   2. "Já vendeu?": o desapego dela está parado ou perto do último dia.
--   3. o passo da Minha Mudança que cai nesta semana.
--
-- Um tipo de preferência só (`reminders`), ligado por padrão na central. O
-- celular nasce desligado, como em todo aviso. Não há e-mail: nada o produz.
--
-- Dado mínimo: de chamada guarda-se só a ÚLTIMA, uma linha por pessoa, sem o que
-- foi escrito nem o telefone, por no máximo 30 dias. As tabelas ficam em
-- `private`, sem grant a cliente algum; a pessoa só alcança a própria linha pelas
-- funções públicas daqui.

-- ── 1. a preferência ────────────────────────────────────────────────────────

alter table public.notification_preferences
  add column reminders boolean not null default true;

alter table public.notification_channel_preferences
  drop constraint notification_channel_preferences_notification_type_check;

alter table public.notification_channel_preferences
  add constraint notification_channel_preferences_notification_type_check
  check (
    notification_type in (
      'comments', 'events', 'mentions', 'messages', 'product_news', 'indications', 'reminders'
    )
  );

create or replace function private.notification_type_key(p_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_type = 'comment' then 'comments'
    when p_type in ('event_rsvp', 'event_change', 'event_reminder') then 'events'
    when p_type = 'direct_message' then 'messages'
    when p_type = 'product_news' then 'product_news'
    when p_type in ('recommendation_request', 'indications_digest') then 'indications'
    when p_type = 'reminder' then 'reminders'
    else null
  end;
$$;

create or replace function private.notification_type_enabled(p_type text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user_id is null then true
    when private.notification_type_key(p_type) is null then true
    when private.notification_type_key(p_type) = 'comments' then coalesce(
      (select np.comments from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'events' then coalesce(
      (select np.events from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'messages' then coalesce(
      (select np.messages from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'mentions' then coalesce(
      (select np.mentions from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'product_news' then coalesce(
      (select np.product_news from public.notification_preferences np where np.user_id = p_user_id),
      false
    )
    when private.notification_type_key(p_type) = 'indications' then coalesce(
      (select np.indications from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    when private.notification_type_key(p_type) = 'reminders' then coalesce(
      (select np.reminders from public.notification_preferences np where np.user_id = p_user_id),
      true
    )
    else true
  end;
$$;

-- ── 2. a última chamada ─────────────────────────────────────────────────────

create table private.last_provider_calls (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provider_id uuid not null references public.provider_profiles (id) on delete cascade,
  locality_id uuid not null references public.localities (id) on delete cascade,
  called_at timestamptz not null default now()
);

comment on table private.last_provider_calls is
  'O último negócio que a pessoa chamou, para perguntar "Deu certo?". Uma linha por pessoa, apagada em 30 dias.';

create index last_provider_calls_provider_idx on private.last_provider_calls (provider_id);
create index last_provider_calls_locality_idx on private.last_provider_calls (locality_id);

alter table private.last_provider_calls enable row level security;
alter table private.last_provider_calls force row level security;
revoke all on table private.last_provider_calls
  from public, anon, authenticated, service_role;

-- ── 3. o registro de cada lembrete ──────────────────────────────────────────
--
-- `cycle` separa uma ocasião da seguinte: a última mexida no anúncio, o mês da
-- mudança. A chave impede o mesmo lembrete duas vezes. Da chamada não se guarda a
-- hora: o texto é fixo, e a linha some em 30 dias, quando pode perguntar de novo.

create table private.reminder_deliveries (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('provider_call', 'listing_check', 'moving_step')),
  target_id uuid not null,
  cycle text not null check (char_length(cycle) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target_id, cycle)
);

create index reminder_deliveries_created_idx on private.reminder_deliveries (created_at);

alter table private.reminder_deliveries enable row level security;
alter table private.reminder_deliveries force row level security;
revoke all on table private.reminder_deliveries
  from public, anon, authenticated, service_role;

-- ── 4. chamou, não deu, e o que a página do negócio pergunta ────────────────

-- Verdadeiro quando a chamada ficou guardada. Quem é da família do dono e a
-- família que já indicou não são perguntados: nada é guardado.
create function public.register_provider_call(p_provider_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_city uuid;
begin
  if v_me is null or not private.can_write_own_content() then
    raise exception 'account cannot write content' using errcode = '42501';
  end if;
  v_city := private.provider_referral_locality(p_provider_id);
  if v_city is null then
    raise exception 'business not found' using errcode = 'P0002';
  end if;
  if not private.may_write_provider_referral(p_provider_id, v_city)
    or exists (
      select 1 from private.active_provider_referrals r
       where r.provider_id = p_provider_id and r.family_id = private.family_key(v_me)
    ) then
    return false;
  end if;

  insert into private.last_provider_calls (user_id, provider_id, locality_id, called_at)
  values (v_me, p_provider_id, v_city, now())
  on conflict (user_id) do update
    set provider_id = excluded.provider_id,
        locality_id = excluded.locality_id,
        called_at = excluded.called_at;
  return true;
end;
$$;

-- Esquece a chamada e dá por lido o "Deu certo?" daquele negócio.
create function private.close_provider_call(p_user_id uuid, p_provider_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.last_provider_calls c
   where c.user_id = p_user_id and c.provider_id = p_provider_id;
  update public.notifications n
     set read_at = now()
   where n.recipient_user_id = p_user_id
     and n.read_at is null
     and n.type = 'reminder'
     and n.target_type = 'provider'
     and n.target_id = p_provider_id;
$$;

-- "Não deu": só a própria chamada, sem dizer nada ao negócio.
create function public.dismiss_provider_call(p_provider_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  perform private.close_provider_call((select auth.uid()), p_provider_id);
end;
$$;

-- A pessoa chamou este negócio e ainda não disse se deu certo?
create function public.my_open_provider_call(p_provider_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from private.last_provider_calls c
     where c.user_id = (select auth.uid())
       and c.provider_id = p_provider_id
       and c.called_at > now() - interval '30 days'
  );
$$;

revoke all on function private.close_provider_call(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.register_provider_call(uuid) from public, anon, service_role;
revoke all on function public.dismiss_provider_call(uuid) from public, anon, service_role;
revoke all on function public.my_open_provider_call(uuid) from public, anon, service_role;
grant execute on function public.register_provider_call(uuid) to authenticated;
grant execute on function public.dismiss_provider_call(uuid) to authenticated;
grant execute on function public.my_open_provider_call(uuid) to authenticated;

-- ── 5. respondeu na tela, o lembrete deixa de esperar ───────────────────────

create function private.close_call_on_referral()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.close_provider_call(new.author_user_id, new.provider_id);
  return null;
end;
$$;

create trigger provider_referrals_close_call
after insert on public.provider_referrals
for each row execute function private.close_call_on_referral();

create function private.close_listing_reminder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications n
     set read_at = now()
   where n.recipient_user_id = old.owner_user_id
     and n.read_at is null
     and n.type = 'reminder'
     and n.target_type = 'listing'
     and n.target_id = old.id;
  return null;
end;
$$;

create trigger listings_close_reminder
after update or delete on public.listings
for each row execute function private.close_listing_reminder();

create function private.close_moving_reminder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications n
     set read_at = now()
   where n.recipient_user_id = new.profile_id
     and n.read_at is null
     and n.type = 'reminder'
     and n.target_type = 'moving_plan'
     and (
       new.month is distinct from old.month
       or pg_catalog.substr(n.action, 13) = any (new.done || new.dismissed)
     );
  return null;
end;
$$;

create trigger moving_plans_close_reminder
after update on public.moving_plans
for each row execute function private.close_moving_reminder();

revoke all on function private.close_call_on_referral() from public, anon, authenticated, service_role;
revoke all on function private.close_listing_reminder() from public, anon, authenticated, service_role;
revoke all on function private.close_moving_reminder() from public, anon, authenticated, service_role;

-- ── 6. os passos e as datas ─────────────────────────────────────────────────

-- Os mesmos identificadores e dias de `packages/contracts/src/mudanca.ts`; o
-- título fica lá. tests/scope confere que as duas listas são iguais.
create function private.moving_reminder_steps()
returns table (step text, days integer)
language sql
immutable
set search_path = ''
as $$
  values
    ('g1a', -30), ('g2a', -20), ('g1b', -3), ('g1c', -2), ('g3a', 2),
    ('g1e', 3), ('g2b', 5), ('g2c', 10), ('g1d', 15);
$$;

-- O último dia do desapego na lista, a mesma conta de `lib/listings/prazo.ts`:
-- a data escolhida; na Mudança sem data, nenhum; senão, 30 dias em Manaus.
create function private.listing_last_day(
  p_available_until date,
  p_moving_month text,
  p_created_at timestamptz
)
returns date
language sql
stable
set search_path = ''
as $$
  select case
    when p_available_until is not null then p_available_until
    when p_moving_month is not null then null
    else (p_created_at at time zone 'America/Manaus')::date + 30
  end;
$$;

revoke all on function private.moving_reminder_steps() from public, anon, authenticated, service_role;
revoke all on function private.listing_last_day(date, text, timestamptz)
  from public, anon, authenticated, service_role;

-- ── 7. o envio ──────────────────────────────────────────────────────────────

-- Quem pode ser lembrado agora: mora na cidade com acesso ativo, a conta não está
-- suspensa nem de saída, o aviso está ligado, e lá são entre 8h e 20h.
create function private.reminder_audience(p_now timestamptz)
returns table (user_id uuid, locality_id uuid, today date)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, m.locality_id, h.local_time::date
    from public.locality_memberships m
    join public.localities l on l.id = m.locality_id
    cross join lateral (
      select p_now at time zone private.state_time_zone(l.state_code) as local_time
    ) h
   where m.kind = 'current'
     and m.access = 'active'
     and h.local_time::time >= time '08:00'
     and h.local_time::time < time '20:00'
     and not private.account_unavailable(m.user_id)
     and private.notification_channel_allows('reminder', 'in_app', m.user_id);
$$;

-- Um lembrete: registra e avisa. Falso quando a ocasião já teve o seu, quando o
-- mesmo ainda espera leitura, ou quando já houve um deste tipo há pouco.
create function private.send_reminder(
  p_user_id uuid,
  p_kind text,
  p_target_type text,
  p_target_id uuid,
  p_action text,
  p_cycle text,
  p_gap interval,
  p_now timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer;
begin
  if exists (
    select 1 from private.reminder_deliveries d
     where d.user_id = p_user_id and d.kind = p_kind and d.created_at > p_now - p_gap
  ) or exists (
    select 1 from public.notifications n
     where n.recipient_user_id = p_user_id
       and n.read_at is null
       and n.type = 'reminder'
       and n.action = p_action
       and n.target_type = p_target_type
       and n.target_id = p_target_id
  ) then
    return false;
  end if;

  insert into private.reminder_deliveries (user_id, kind, target_id, cycle, created_at)
  values (p_user_id, p_kind, p_target_id, p_cycle, p_now)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return false;
  end if;

  insert into public.notifications
    (recipient_user_id, actor_user_id, type, action, target_type, target_id)
  values (p_user_id, null, 'reminder', p_action, p_target_type, p_target_id);
  return true;
end;
$$;

-- `private.can_see_provider` para uma pessoa dita, porque o job não tem sessão. É o
-- mesmo corpo com `p_user_id` no lugar de `auth.uid()`; pgTAP reprova se um mudar
-- sem o outro (supabase/tests/reminders.sql).
create function private.can_user_see_provider(p_user_id uuid, p_provider_id uuid)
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
       and p.owner_user_id = p_user_id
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
           (r.scope_type = 'locality' and exists (
             select 1 from public.locality_memberships lm
              where lm.user_id = p_user_id and lm.locality_id = r.scope_id
           ))
           or (r.scope_type = 'community' and exists (
             select 1 from public.community_memberships cm
              where cm.community_id = r.scope_id and cm.user_id = p_user_id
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
                    and cm.user_id = p_user_id
                    and cm.status = 'approved'
               )
             )
             or (
               r.scope_type = 'locality'
               and exists (
                 select 1
                   from public.locality_memberships lm
                  where lm.locality_id = r.scope_id
                    and lm.user_id = p_user_id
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
              where viewer_membership.user_id = p_user_id
                and viewer_membership.locality_id = r.scope_id
                and viewer_membership.kind = 'current'
                and viewer_membership.access = 'active'
         )
         )
       )
  );
$$;

-- O "Deu certo?" sobre o negócio de alguém bloqueado some da caixa e da contagem,
-- nos dois sentidos. O aviso não tem ator, então o filtro de atores não o alcança.
create function private.drop_reminders_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.notifications n
   using public.provider_profiles p
   where n.type = 'reminder'
     and n.target_type = 'provider'
     and n.target_id = p.id
     and (
       (n.recipient_user_id = new.blocker_user_id and p.owner_user_id = new.blocked_user_id)
       or (n.recipient_user_id = new.blocked_user_id and p.owner_user_id = new.blocker_user_id)
     );
  return null;
end;
$$;

create trigger dm_blocks_drop_reminders
after insert on public.dm_blocks
for each row execute function private.drop_reminders_on_block();

revoke all on function private.can_user_see_provider(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function private.drop_reminders_on_block()
  from public, anon, authenticated, service_role;

create function private.dispatch_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_count integer := 0;
begin
  -- Duas execuções juntas não avisam em dobro.
  if not pg_catalog.pg_try_advisory_xact_lock(
    pg_catalog.hashtextextended('bivaque-reminders', 0)
  ) then
    return 0;
  end if;

  delete from private.last_provider_calls where called_at < p_now - interval '30 days';
  delete from private.reminder_deliveries
   where created_at < p_now - interval '1 year'
      or (kind = 'provider_call' and created_at <= p_now - interval '30 days');
  -- O aviso e o envio ao celular também dizem qual negócio ela chamou.
  delete from public.notifications
   where type = 'reminder' and target_type = 'provider'
     and created_at <= p_now - interval '30 days';
  delete from public.outbox
   where type = 'reminder' and payload ->> 'target_type' = 'provider'
     and created_at <= p_now - interval '30 days';
  -- Negócio reivindicado depois do aviso por alguém com bloqueio.
  delete from public.notifications n
   using public.provider_profiles p, public.dm_blocks b
   where n.type = 'reminder' and n.target_type = 'provider' and n.target_id = p.id
     and (
       (b.blocker_user_id = n.recipient_user_id and b.blocked_user_id = p.owner_user_id)
       or (b.blocker_user_id = p.owner_user_id and b.blocked_user_id = n.recipient_user_id)
     );

  -- "Deu certo?": 20 h depois da chamada (com a janela do dia, nunca no mesmo
  -- dia), enquanto ela mora na cidade do negócio e ainda pode vê-lo. O mesmo
  -- negócio só volta a ser perguntado depois de 30 dias.
  for v_row in
    select a.user_id, c.provider_id
      from private.reminder_audience(p_now) a
      join private.last_provider_calls c
        on c.user_id = a.user_id and c.locality_id = a.locality_id
      join public.provider_profiles p on p.id = c.provider_id and not p.is_deleted
     where c.called_at <= p_now - interval '20 hours'
       and private.provider_locality_id(p.id) = a.locality_id
       and (p.owner_user_id is null or (
         not private.account_unavailable(p.owner_user_id)
         and not exists (
           select 1 from public.dm_blocks b
            where (b.blocker_user_id = a.user_id and b.blocked_user_id = p.owner_user_id)
               or (b.blocker_user_id = p.owner_user_id and b.blocked_user_id = a.user_id)
         )
       ))
       and not exists (
         select 1 from private.active_provider_referrals r
          where r.provider_id = p.id and r.family_id = private.family_key(a.user_id)
       )
       and not exists (
         select 1 from private.reminder_deliveries d
          where d.user_id = a.user_id
            and d.kind = 'provider_call'
            and d.target_id = p.id
       )
       and private.can_user_see_provider(a.user_id, p.id)
  loop
    if private.send_reminder(
      v_row.user_id, 'provider_call', 'provider', v_row.provider_id, 'provider_call',
      'chamada', interval '20 hours', p_now
    ) then
      v_count := v_count + 1;
    end if;
  end loop;

  -- "Já vendeu?": 10 dias sem o dono mexer, ou nos três últimos dias da lista
  -- (com pelo menos 3 dias sem mexer, para não perguntar a quem acabou de
  -- responder). Um por dia; o que sai da lista antes vem primeiro.
  for v_row in
    select a.user_id, l.id, l.updated_at, l.ending, l.last_day
      from private.reminder_audience(p_now) a
      join lateral (
        select x.id, x.updated_at, d.last_day,
               d.last_day is not null and d.last_day < d.today + 3 as ending
          from public.listings x
          cross join lateral (
            select private.listing_last_day(x.available_until, x.moving_month, x.created_at)
                     as last_day,
                   (p_now at time zone 'America/Manaus')::date as today
          ) d
         where x.owner_user_id = a.user_id
           and x.kind = 'item'
           and x.status = 'active'
           and not x.moderation_hidden
           and (
             x.locality_id = a.locality_id
             or exists (
               select 1
                 from public.communities c
                 join public.community_memberships cm
                   on cm.community_id = c.id
                  and cm.user_id = a.user_id
                  and cm.status = 'approved'
                where c.id = x.community_id and c.locality_id = a.locality_id
             )
           )
           and (d.last_day is null or d.last_day >= d.today)
           and (
             x.updated_at <= p_now - interval '10 days'
             or (x.updated_at <= p_now - interval '3 days' and d.last_day < d.today + 3)
           )
      ) l on true
     order by l.ending desc, l.last_day nulls last, l.updated_at
  loop
    if private.send_reminder(
      v_row.user_id, 'listing_check', 'listing', v_row.id, 'listing_check',
      case when v_row.ending then 'fim:' || v_row.last_day else 'parado:' || v_row.updated_at end,
      interval '20 hours', p_now
    ) then
      v_count := v_count + 1;
    end if;
  end loop;

  -- O passo da semana: o mês gravado no plano ou, sem plano, o da chegada
  -- declarada; quem tirou a data não é lembrado. Vale o passo aberto cuja data
  -- cai a até 7 dias de hoje, o mais antigo primeiro, um por semana.
  for v_row in
    select a.user_id, plan.month, s.step
      from private.reminder_audience(p_now) a
      cross join lateral (
        select mp.month, mp.done || mp.dismissed as closed
          from public.moving_plans mp
         where mp.profile_id = a.user_id
        union all
        select pg_catalog.to_char(em.arrival_date, 'MM/YYYY'), '{}'::text[]
          from public.member_entry_moments em
         where em.user_id = a.user_id
           and em.arrival_date is not null
           and not exists (
             select 1 from public.moving_plans mp where mp.profile_id = a.user_id
           )
      ) plan
      join private.moving_reminder_steps() s
        on not s.step = any (plan.closed)
       and pg_catalog.to_date('01/' || plan.month, 'DD/MM/YYYY') + s.days
           between a.today - 7 and a.today + 7
     where plan.month is not null
     order by s.days
  loop
    if private.send_reminder(
      v_row.user_id, 'moving_step', 'moving_plan', v_row.user_id, 'moving_step_' || v_row.step,
      v_row.step || ':' || v_row.month, interval '6 days 20 hours', p_now
    ) then
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

revoke all on function private.reminder_audience(timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function private.send_reminder(uuid, text, text, uuid, text, text, interval, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function private.dispatch_reminders(timestamptz)
  from public, anon, authenticated, service_role;

select cron.schedule('bivaque-reminders', '7 * * * *', 'select private.dispatch_reminders()');

-- ── 8. a exclusão da conta conhece as duas tabelas ──────────────────────────
--
-- Cópia da definição vigente (20261223140000_moving_plans) com as linhas
-- destes avisos a mais; o resto é o mesmo corpo.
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
  delete from private.last_provider_calls where user_id = p_user_id;
  delete from private.reminder_deliveries where user_id = p_user_id;
  delete from public.outbox
   where recipient = p_user_id::text and type in ('reminder', 'wanted_item');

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
