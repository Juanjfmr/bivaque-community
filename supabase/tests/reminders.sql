-- Lembretes (F09 R14): "Deu certo?", "Já vendeu?" e o passo da mudança.
-- Execução somente em Supabase LOCAL: fixtures sintéticas e rollback.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\ir fixtures/foundation.inc

insert into public.provider_profiles (id, owner_user_id, display_name, category, listing_source)
values
  ('90000000-0000-4000-8000-000000000001', null, 'Ficha comunitaria', 'alimentacao', 'seed_whatsapp'),
  ('90000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002',
   'Negocio com dono', 'alimentacao', 'owner'),
  ('90000000-0000-4000-8000-000000000003', null, 'Ficha de outra cidade', 'alimentacao', 'seed_whatsapp');
insert into public.provider_reach (provider_id, scope_type, scope_id, source, active)
values
  ('90000000-0000-4000-8000-000000000001', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true),
  ('90000000-0000-4000-8000-000000000002', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true),
  ('90000000-0000-4000-8000-000000000003', 'locality', '00000000-0000-4000-8000-000000000002', 'free', true);

create function pg_temp.agir(p_uid text)
returns void language plpgsql as $$
begin
  reset role;
  if p_uid is null then
    perform set_config('request.jwt.claim.sub', '', true);
    return;
  end if;
  perform set_config('request.jwt.claim.sub', p_uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end;
$$;

-- "Agora" do job: amanhã, na hora pedida de Manaus.
create function pg_temp.manaus(p_hora text default '12:00')
returns timestamptz language sql stable as $$
  select (((now() at time zone 'America/Manaus')::date + 1) + p_hora::time) at time zone 'America/Manaus';
$$;

create function pg_temp.avisos(p_uid text, p_acao text default null)
returns integer language sql stable as $$
  select count(*)::int from public.notifications
   where recipient_user_id = p_uid::uuid and type = 'reminder' and read_at is null
     and (p_acao is null or action = p_acao);
$$;

create function pg_temp.zerar()
returns void language sql as $$
  delete from public.notifications where type = 'reminder';
  delete from private.reminder_deliveries;
$$;

-- ── estrutura e privilégio ──────────────────────────────────────────────────
select ok(
  (select bool_and(relrowsecurity and relforcerowsecurity) from pg_class
    where oid in ('private.last_provider_calls'::regclass, 'private.reminder_deliveries'::regclass)),
  'as duas tabelas tem RLS habilitada e forcada'
);
select ok(
  not exists (
    select 1
      from unnest(array['anon', 'authenticated', 'service_role']) papel,
           unnest(array['private.last_provider_calls', 'private.reminder_deliveries']) tabela,
           unnest(array['select', 'insert', 'update', 'delete']) acao
     where has_table_privilege(papel, tabela, acao)
  ),
  'nenhum papel da API alcanca as tabelas'
);
select ok(
  not has_function_privilege('authenticated', 'private.dispatch_reminders(timestamptz)', 'execute')
  and not has_function_privilege('service_role', 'private.dispatch_reminders(timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.register_provider_call(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.dismiss_provider_call(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.my_open_provider_call(uuid)', 'execute'),
  'so o cron envia, e visitante nao registra chamada'
);
select is(
  (select schedule from cron.job where jobname = 'bivaque-reminders'),
  '7 * * * *',
  'o job roda de hora em hora'
);

-- A regra de quem vê o negócio existe em dois lugares: mudou uma, muda a outra.
select is(
  (select regexp_replace(replace(replace(prosrc, '(select auth.uid())', 'p_user_id'),
            'private.is_locality_member(r.scope_id)',
            'exists ( select 1 from public.locality_memberships lm where lm.user_id = p_user_id and lm.locality_id = r.scope_id )'),
            '\s+', ' ', 'g')
     from pg_proc where oid = 'private.can_see_provider(uuid)'::regprocedure),
  (select regexp_replace(prosrc, '\s+', ' ', 'g')
     from pg_proc where oid = 'private.can_user_see_provider(uuid, uuid)'::regprocedure),
  'can_user_see_provider e a mesma regra de can_see_provider'
);
select ok(
  not has_function_privilege('authenticated', 'private.can_user_see_provider(uuid, uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.can_user_see_provider(uuid, uuid)', 'execute'),
  'ninguem pergunta pela visao de outra pessoa'
);

-- ── registrar a chamada ─────────────────────────────────────────────────────
select pg_temp.agir('10000000-0000-4000-8000-000000000001');
select ok(public.register_provider_call('90000000-0000-4000-8000-000000000001'), 'membro registra a chamada');
select ok(public.my_open_provider_call('90000000-0000-4000-8000-000000000001'), 'e a pagina passa a perguntar');
select throws_ok(
  $$ select public.register_provider_call('90000000-0000-4000-8000-000000000003') $$,
  'P0002', null, 'negocio de outra cidade nao existe para ele'
);
select ok(public.register_provider_call('90000000-0000-4000-8000-000000000002'), 'chamar outro negocio troca a chamada');
select ok(not public.my_open_provider_call('90000000-0000-4000-8000-000000000001'), 'so a ultima fica guardada');
select pg_temp.agir('10000000-0000-4000-8000-000000000002');
select ok(not public.register_provider_call('90000000-0000-4000-8000-000000000002'), 'o dono nao chama o proprio negocio');
select ok(not public.my_open_provider_call('90000000-0000-4000-8000-000000000002'), 'ninguem ve a chamada de outra pessoa');
select lives_ok(
  $$ select public.dismiss_provider_call('90000000-0000-4000-8000-000000000002') $$,
  'dispensar o que nao e seu nao faz nada'
);
select pg_temp.agir(null);
select is((select count(*)::int from private.last_provider_calls), 1, 'a chamada do outro continua la');

insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000004');
select pg_temp.agir('10000000-0000-4000-8000-000000000004');
select throws_ok(
  $$ select public.register_provider_call('90000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'conta suspensa nao registra'
);
select pg_temp.agir(null);
delete from public.profile_suspensions;

-- ── "Deu certo?" ────────────────────────────────────────────────────────────
update private.last_provider_calls set called_at = pg_temp.manaus() - interval '19 hours';
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'antes de 20 horas nao pergunta');
update private.last_provider_calls set called_at = pg_temp.manaus() - interval '25 hours';
select is(private.dispatch_reminders(pg_temp.manaus('07:59')), 0, 'antes das 8h nao lembra');
select is(private.dispatch_reminders(pg_temp.manaus('20:00')), 0, 'a partir das 20h nao lembra');

insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'bloqueio com o dono: nao pergunta');
delete from public.dm_blocks;
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'nem no outro sentido');
delete from public.dm_blocks;

insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000001');
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'conta suspensa nao recebe');
delete from public.profile_suspensions;
insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000002');
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'dono suspenso: nao pergunta sobre o negocio dele');
delete from public.profile_suspensions;

insert into public.notification_preferences (user_id, reminders)
values ('10000000-0000-4000-8000-000000000001', false);
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'preferencia desligada nao recebe');
update public.notification_preferences set reminders = true;

update public.locality_memberships set access = 'read_only'
 where user_id = '10000000-0000-4000-8000-000000000001';
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'sem acesso ativo na cidade nao recebe');
update public.locality_memberships set access = 'active'
 where user_id = '10000000-0000-4000-8000-000000000001';

update private.last_provider_calls set locality_id = '00000000-0000-4000-8000-000000000002';
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'mudou de cidade: a chamada de la nao vira lembrete');
update private.last_provider_calls set locality_id = '00000000-0000-4000-8000-000000000001';

-- O dono sai da cidade: o negócio fica, mas ela não o vê mais.
update public.locality_memberships set access = 'read_only'
 where user_id = '10000000-0000-4000-8000-000000000002';
select ok(
  not private.can_user_see_provider('10000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000002'),
  'ela deixou de ver o negocio'
);
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'negocio que ela nao ve mais nao vira lembrete');
update public.locality_memberships set access = 'active'
 where user_id = '10000000-0000-4000-8000-000000000002';

select is(private.dispatch_reminders(pg_temp.manaus()), 1, 'no dia seguinte pergunta se deu certo');
select is(
  (select cycle from private.reminder_deliveries where kind = 'provider_call'), 'chamada',
  'o registro nao guarda a hora da chamada'
);
select is(
  (select row(action, target_type, target_id, actor_user_id)::text from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000001' and type = 'reminder'),
  '(provider_call,provider,90000000-0000-4000-8000-000000000002,)',
  'o aviso aponta para o negocio e nao tem ator'
);
select is(
  (select count(*)::int from public.outbox where type = 'reminder'), 0,
  'sem escolher o celular, nada vai para o celular'
);
select is(private.dispatch_reminders(pg_temp.manaus()), 0, 'rodar de novo nao repete');
select is(private.dispatch_reminders(pg_temp.manaus() + interval '3 days'), 0, 'nem dias depois');


-- bloqueio depois do aviso: some da caixa e da contagem, nos dois sentidos
savepoint bloqueio;
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004');
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000001'), 1, 'bloquear outra pessoa nao mexe no aviso');
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select is(
  (select count(*)::int from public.notifications where type = 'reminder'), 0,
  'ela bloqueou o dono: o aviso some'
);
rollback to savepoint bloqueio;
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
select is(
  (select count(*)::int from public.notifications where type = 'reminder'), 0,
  'o dono a bloqueou: o aviso some tambem'
);
rollback to savepoint bloqueio;
-- ficha sem dono, reivindicada depois por quem ela bloqueou
update public.provider_profiles set owner_user_id = null
 where id = '90000000-0000-4000-8000-000000000002';
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000001'), 1, 'sem dono, o bloqueio nao mexe no aviso');
update public.provider_profiles set owner_user_id = '10000000-0000-4000-8000-000000000002'
 where id = '90000000-0000-4000-8000-000000000002';
select private.dispatch_reminders(pg_temp.manaus());
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000001'), 0, 'reivindicada por ele, o aviso some na rodada seguinte');
rollback to savepoint bloqueio;

-- 30 dias: some o registro, o aviso (lido ou não) e o envio ao celular
savepoint prazo;
delete from private.last_provider_calls;
insert into public.outbox (recipient, channel, type, payload, created_at)
values ('10000000-0000-4000-8000-000000000001', 'push', 'reminder', '{"target_type":"provider"}', now()),
       ('10000000-0000-4000-8000-000000000001', 'push', 'reminder', '{"target_type":"listing"}', now());
insert into private.reminder_deliveries (user_id, kind, target_id, cycle, created_at)
values ('10000000-0000-4000-8000-000000000001', 'listing_check', gen_random_uuid(), 'x', now());
select private.dispatch_reminders(now() + interval '29 days');
select is(
  (select count(*)::int from private.reminder_deliveries where kind = 'provider_call')
  + (select count(*)::int from public.notifications where type = 'reminder' and target_type = 'provider')
  + (select count(*)::int from public.outbox where type = 'reminder' and payload ->> 'target_type' = 'provider'),
  3, 'antes de 30 dias ficam'
);
update public.notifications set read_at = now() where type = 'reminder';
select private.dispatch_reminders(pg_temp.manaus() + interval '30 days');
select is(
  (select count(*)::int from private.reminder_deliveries where kind = 'provider_call')
  + (select count(*)::int from public.notifications where type = 'reminder' and target_type = 'provider')
  + (select count(*)::int from public.outbox where type = 'reminder' and payload ->> 'target_type' = 'provider'),
  0, 'aos 30 dias nada mais diz qual negocio ela chamou'
);
select is(
  (select count(*)::int from private.reminder_deliveries where kind = 'listing_check')
  + (select count(*)::int from public.outbox where type = 'reminder' and payload ->> 'target_type' = 'listing'),
  2, 'os outros lembretes seguem o prazo deles'
);
rollback to savepoint prazo;

select pg_temp.agir('10000000-0000-4000-8000-000000000001');
select public.dismiss_provider_call('90000000-0000-4000-8000-000000000002');
select pg_temp.agir(null);
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000001'), 0, 'Nao deu: o aviso fica lido');
select is((select count(*)::int from private.last_provider_calls), 0, 'e a chamada some');

-- chamou de novo o mesmo negócio: não pergunta outra vez em 30 dias
insert into private.last_provider_calls (user_id, provider_id, locality_id, called_at)
values ('10000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000002',
        '00000000-0000-4000-8000-000000000001', pg_temp.manaus() + interval '2 days');
select is(private.dispatch_reminders(pg_temp.manaus() + interval '4 days'), 0, 'o mesmo negocio nao volta em 30 dias');

-- indicar responde a pergunta
select pg_temp.zerar();
select is(private.dispatch_reminders(pg_temp.manaus() + interval '4 days'), 1, 'pergunta de novo sem registro');
insert into public.provider_referrals (provider_id, locality_id, author_user_id)
values ('90000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000001');
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000001'), 0, 'indicou: o aviso fica lido');
select is((select count(*)::int from private.last_provider_calls), 0, 'e a chamada some');
select pg_temp.agir('10000000-0000-4000-8000-000000000001');
select ok(
  not public.register_provider_call('90000000-0000-4000-8000-000000000002'),
  'quem ja indicou nao e perguntado de novo'
);
select pg_temp.agir(null);

insert into private.last_provider_calls (user_id, provider_id, locality_id, called_at)
values ('10000000-0000-4000-8000-000000000004', '90000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000001', pg_temp.manaus() - interval '31 days');
select private.dispatch_reminders(pg_temp.manaus());
select is((select count(*)::int from private.last_provider_calls), 0, 'a chamada e apagada em 30 dias');

-- ── "Já vendeu?" ────────────────────────────────────────────────────────────
select pg_temp.zerar();
insert into public.listings (
  id, owner_user_id, kind, status, title, locality_id, published_at, created_at, updated_at,
  available_until, category, price_cents, condition
)
select ('a0000000-0000-4000-8000-00000000000' || n)::uuid, dono::uuid, tipo::public.listing_kind,
       situacao::public.listing_status, 'Anuncio ' || n,
       cidade::uuid, now(), pg_temp.manaus() - criado * interval '1 day',
       pg_temp.manaus() - mexido * interval '1 day',
       case when acaba is null then null
            else (pg_temp.manaus() at time zone 'America/Manaus')::date + acaba end,
       case when tipo = 'item' then 'casa_moveis' end, 1000,
       case when tipo = 'item' then 'used'::public.listing_condition end
  from (values
    -- parado há 11 dias
    (1, '10000000-0000-4000-8000-000000000002', 'item', 'active', '00000000-0000-4000-8000-000000000001', 11, 11, null::int),
    -- acaba amanhã, mexido há 4 dias
    (2, '10000000-0000-4000-8000-000000000002', 'item', 'active', '00000000-0000-4000-8000-000000000001', 20, 4, 1),
    -- novo
    (3, '10000000-0000-4000-8000-000000000004', 'item', 'active', '00000000-0000-4000-8000-000000000001', 1, 1, null),
    -- acaba hoje, mas o dono respondeu ontem
    (4, '10000000-0000-4000-8000-000000000004', 'item', 'active', '00000000-0000-4000-8000-000000000001', 20, 1, 0),
    -- prazo já terminou
    (5, '10000000-0000-4000-8000-000000000004', 'item', 'active', '00000000-0000-4000-8000-000000000001', 60, 20, -1),
    -- pausado, e imóvel
    (6, '10000000-0000-4000-8000-000000000004', 'item', 'paused', '00000000-0000-4000-8000-000000000001', 15, 15, null),
    (7, '10000000-0000-4000-8000-000000000004', 'property', 'active', '00000000-0000-4000-8000-000000000001', 15, 15, null),
    -- anúncio que ficou na cidade antiga do dono
    (8, '10000000-0000-4000-8000-000000000003', 'item', 'active', '00000000-0000-4000-8000-000000000001', 15, 15, null),
    -- o prazo terminou há mais de uma semana, e num pausado
    (9, '10000000-0000-4000-8000-000000000001', 'item', 'active', '00000000-0000-4000-8000-000000000001', 60, 20, -8),
    (0, '10000000-0000-4000-8000-000000000001', 'item', 'paused', '00000000-0000-4000-8000-000000000001', 60, 20, -1)
  ) v (n, dono, tipo, situacao, cidade, criado, mexido, acaba);

select is(private.dispatch_reminders(pg_temp.manaus()), 2, 'um por dia e por pessoa');
select results_eq(
  $$select action, target_id::text from public.notifications where type = 'reminder' order by action$$,
  $$values ('listing_check', 'a0000000-0000-4000-8000-000000000002'),
           ('listing_expired', 'a0000000-0000-4000-8000-000000000005')$$,
  'o que sai da lista antes vem primeiro, e o prazo que terminou tem o proprio aviso'
);
select is(private.dispatch_reminders(pg_temp.manaus() + interval '1 day'), 2, 'no outro dia, o parado e o que terminou ontem');
select is(
  (select count(*)::int from public.notifications
    where type = 'reminder' and right(target_id::text, 1) in ('0', '3', '6', '7', '8', '9')),
  0,
  'novo, vencido ha mais de uma semana, pausado, imovel e de outra cidade nao lembram'
);
select is(
  pg_temp.avisos('10000000-0000-4000-8000-000000000004', 'listing_check'), 0,
  'quem respondeu ontem nao e perguntado antes de o prazo acabar'
);
select is(private.dispatch_reminders(pg_temp.manaus() + interval '2 days'), 1, 'o que acabava amanha terminou');
select results_eq(
  $$select action from public.notifications
     where type = 'reminder' and target_id = 'a0000000-0000-4000-8000-000000000002'$$,
  $$values ('listing_expired')$$,
  'e o aviso novo toma o lugar do "continua na lista"'
);
select is(private.dispatch_reminders(pg_temp.manaus() + interval '3 days'), 0, 'nenhum prazo avisa duas vezes');

-- Renovar dá o aviso por lido; o prazo novo, quando terminar, avisa de novo.
savepoint renovado;
update public.listings
   set available_until = (pg_temp.manaus() at time zone 'America/Manaus')::date + 15
 where id = 'a0000000-0000-4000-8000-000000000005';
select is(
  (select count(*)::int from public.notifications
    where target_id = 'a0000000-0000-4000-8000-000000000005' and read_at is null), 0, 'renovou: o aviso fica lido'
);
insert into public.notification_preferences (user_id, reminders)
values ('10000000-0000-4000-8000-000000000004', false)
on conflict (user_id) do update set reminders = false;
delete from public.listings where id <> 'a0000000-0000-4000-8000-000000000005';
select is(private.dispatch_reminders(pg_temp.manaus() + interval '16 days'), 0, 'com Lembretes desligado nao avisa');
update public.notification_preferences set reminders = true
 where user_id = '10000000-0000-4000-8000-000000000004';
select is(private.dispatch_reminders(pg_temp.manaus() + interval '16 days'), 1, 'prazo novo, aviso novo');
rollback to savepoint renovado;

select pg_temp.agir('10000000-0000-4000-8000-000000000002');
select public.transition_listing('a0000000-0000-4000-8000-000000000002', 'sell');
select pg_temp.agir(null);
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000002', 'listing_check'), 1, 'vendeu: o do outro anuncio continua');
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000002', 'listing_expired'), 0, 'e aquele fica lido');
delete from public.listings where id = 'a0000000-0000-4000-8000-000000000001';
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000002', 'listing_check'), 0, 'apagou: o outro tambem');

-- ── o passo da mudança ──────────────────────────────────────────────────────
select pg_temp.zerar();
delete from public.listings;
-- Fixa o dia 28 de um mês: a faxina (-2) e o ar (-3) do mês seguinte caem na semana.
create function pg_temp.dia28()
returns timestamptz language sql stable as $$
  select (date_trunc('month', now() at time zone 'America/Manaus') + interval '1 month 27 days 12 hours')
         at time zone 'America/Manaus';
$$;
create function pg_temp.mes_seguinte()
returns text language sql stable as $$
  select to_char((pg_temp.dia28() at time zone 'America/Manaus') + interval '10 days', 'MM/YYYY');
$$;
insert into public.moving_plans (profile_id, month, done, dismissed)
values
  ('10000000-0000-4000-8000-000000000001', pg_temp.mes_seguinte(), '{}', '{g1c}'),
  ('10000000-0000-4000-8000-000000000002', null, '{}', '{}'),
  ('10000000-0000-4000-8000-000000000004', to_char(pg_temp.dia28() + interval '5 months', 'MM/YYYY'), '{}', '{}');
insert into public.member_entry_moments (user_id, moment, arrival_date)
values ('10000000-0000-4000-8000-000000000002', 'arriving',
        to_date('01/' || pg_temp.mes_seguinte(), 'DD/MM/YYYY'));

select is(private.dispatch_reminders(pg_temp.dia28()), 1, 'so quem tem passo nesta semana');
select is(
  (select row(recipient_user_id, action, target_type, target_id)::text from public.notifications where type = 'reminder'),
  '(10000000-0000-4000-8000-000000000001,moving_step_g1b,moving_plan,10000000-0000-4000-8000-000000000001)',
  'o passo dispensado fica fora, e quem tirou a data nao e lembrado'
);
select is(private.dispatch_reminders(pg_temp.dia28() + interval '2 days'), 0, 'um passo por semana');
update public.moving_plans set done = '{g1b}'
 where profile_id = '10000000-0000-4000-8000-000000000001';
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000001'), 0, 'fez o passo: o aviso fica lido');
select is(private.dispatch_reminders(pg_temp.dia28() + interval '7 days'), 1, 'na semana seguinte, o proximo');
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000001', 'moving_step_g3a'), 1, 'e e o passo certo');
update public.moving_plans set month = null
 where profile_id = '10000000-0000-4000-8000-000000000001';
select is(pg_temp.avisos('10000000-0000-4000-8000-000000000001'), 0, 'tirou a data: o aviso fica lido');

delete from public.moving_plans where profile_id = '10000000-0000-4000-8000-000000000002';
select pg_temp.zerar();
select is(private.dispatch_reminders(pg_temp.dia28()), 1, 'sem plano vale a chegada declarada');

-- ── celular, só por escolha ─────────────────────────────────────────────────
select pg_temp.zerar();
delete from public.outbox where type = 'reminder';
insert into public.notification_channel_preferences (user_id, notification_type, channel, enabled)
values ('10000000-0000-4000-8000-000000000002', 'reminders', 'push', true);
select private.dispatch_reminders(pg_temp.dia28());
select is(
  (select count(*)::int from public.outbox where type = 'reminder' and channel = 'push'
     and recipient = '10000000-0000-4000-8000-000000000002'),
  1,
  'quem ligou o celular recebe la tambem'
);

-- ── exclusão da conta ───────────────────────────────────────────────────────
insert into private.last_provider_calls (user_id, provider_id, locality_id)
values ('10000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000001');
insert into public.account_deletion_requests (user_id, requested_at, due_at)
values ('10000000-0000-4000-8000-000000000002', now() - interval '16 days', now() - interval '1 day');
select pg_temp.zerar();
select is(private.dispatch_reminders(pg_temp.dia28()), 0, 'conta de saida nao recebe');
insert into private.reminder_deliveries (user_id, kind, target_id, cycle)
values ('10000000-0000-4000-8000-000000000002', 'moving_step', '10000000-0000-4000-8000-000000000002', 'x');
insert into private.last_provider_calls (user_id, provider_id, locality_id)
values ('10000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000001')
on conflict do nothing;
insert into public.outbox (recipient, channel, type, payload)
values ('10000000-0000-4000-8000-000000000002', 'push', 'reminder', '{}'),
       ('10000000-0000-4000-8000-000000000002', 'push', 'wanted_item', '{}');
select is(public.finalize_account_deletion('10000000-0000-4000-8000-000000000002'), 'purged', 'a purga conclui');
select is(
  (select count(*)::int from private.last_provider_calls) + (select count(*)::int from private.reminder_deliveries)
  + (select count(*)::int from public.outbox
      where recipient = '10000000-0000-4000-8000-000000000002' and type in ('reminder', 'wanted_item')),
  0,
  'e nao sobra chamada, registro nem envio'
);

select * from finish();
rollback;
