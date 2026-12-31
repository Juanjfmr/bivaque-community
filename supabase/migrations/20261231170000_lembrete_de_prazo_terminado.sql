-- "Já vendeu?" também quando o prazo do desapego terminou (F09 R14, F06 R18).
--
-- O anúncio sai da lista sozinho e o dono pode não voltar à tela para saber. O aviso
-- é o mesmo tipo e a mesma preferência dos lembretes, com ação própria
-- (`listing_expired`), uma vez por prazo. Ele toma o lugar do "continua na lista"
-- daquele anúncio, que deixou de ser verdade. Anúncio vencido há mais de 7 dias não
-- avisa: ligar isto não acorda o que já ficou para trás.
--
-- É o corpo vigente (20261231140432_lembretes) com o laço do desapego mudado.
-- Provado em supabase/tests/reminders.sql.

create or replace function private.dispatch_reminders(p_now timestamptz default now())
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

  -- "Já vendeu?": 10 dias sem o dono mexer, nos três últimos dias da lista (com
  -- pelo menos 3 dias sem mexer, para não perguntar a quem acabou de responder)
  -- ou quando o prazo terminou, até 7 dias depois. Um por dia; o que sai da lista
  -- antes vem primeiro.
  for v_row in
    select a.user_id, l.id, l.updated_at, l.ending, l.expired, l.last_day
      from private.reminder_audience(p_now) a
      join lateral (
        select x.id, x.updated_at, d.last_day,
               d.last_day is not null and d.last_day < d.today + 3 as ending,
               d.last_day is not null and d.last_day < d.today as expired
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
           and (d.last_day is null or d.last_day >= d.today - 7)
           and (
             d.last_day < d.today
             or x.updated_at <= p_now - interval '10 days'
             or (x.updated_at <= p_now - interval '3 days' and d.last_day < d.today + 3)
           )
      ) l on true
     order by l.ending desc, l.last_day nulls last, l.updated_at
  loop
    if private.send_reminder(
      v_row.user_id, 'listing_check', 'listing', v_row.id,
      case when v_row.expired then 'listing_expired' else 'listing_check' end,
      case
        when v_row.expired then 'venceu:' || v_row.last_day
        when v_row.ending then 'fim:' || v_row.last_day
        else 'parado:' || v_row.updated_at
      end,
      interval '20 hours', p_now
    ) then
      if v_row.expired then
        delete from public.notifications n
         where n.recipient_user_id = v_row.user_id
           and n.type = 'reminder'
           and n.action = 'listing_check'
           and n.target_type = 'listing'
           and n.target_id = v_row.id;
      end if;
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

-- `create or replace` mantém os privilégios; repetido para o arquivo valer sozinho.
revoke all on function private.dispatch_reminders(timestamptz)
  from public, anon, authenticated, service_role;
