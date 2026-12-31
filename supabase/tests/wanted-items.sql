-- "O que você procura" (F09 R15): desapego novo que combina com um pedido aberto.
-- Execução somente em Supabase LOCAL: fixtures sintéticas e rollback.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\ir fixtures/foundation.inc

-- ── o que combina ───────────────────────────────────────────────────────────
select is(
  private.wanted_item_matches(private.wanted_item_words(pedido), anuncio), espera,
  pedido || ' / ' || anuncio
)
from (values
  ('Procuro berço', 'Berço branco com colchão', true),
  ('Quero comprar sofá usado', 'Sofá-cama de 3 lugares', true),
  ('Procuro guarda-roupa de casal', 'Guarda roupas 6 portas', true),
  ('Alguém tem TV usada?', 'Televisão 42 polegadas', true),
  ('Quero uma bike infantil', 'Bicicleta aro 16', true),
  ('Compro cadeiras', 'Cadeira de escritório', true),
  ('Procuro farda de instrução', 'Fardamento tamanho M', true),
  ('Comprar violão para meu filho', 'Violão Giannini', true),
  ('Comprar violão para meu filho', 'Cama do filho', false),
  ('Procuro cama de casal', 'Toalha de casal', false),
  ('Procuro guarda-roupa', 'Guarda-sol de praia', false),
  ('Quem conserta geladeira usada?', 'Geladeira frost free', false),
  ('Procuro montador de guarda-roupa', 'Guarda-roupa 4 portas', false),
  ('Quero alugar mesas e cadeiras', 'Mesa com 4 cadeiras', false),
  ('Vendo sofá usado', 'Sofá de canto', false),
  ('Procuro pediatra', 'Livro de pediatria', false),
  ('Geladeira faz barulho, é normal?', 'Geladeira frost free', false),
  ('Comprar usado', 'Mesa de jantar', false)
) v (pedido, anuncio, espera);

-- ── estrutura ───────────────────────────────────────────────────────────────
select ok(
  not has_function_privilege('authenticated', 'private.dispatch_wanted_items(timestamptz)', 'execute')
  and not has_function_privilege('service_role', 'private.dispatch_wanted_items(timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.wanted_item_words(text)', 'execute'),
  'so o cron envia'
);
select is(
  (select schedule from cron.job where jobname = 'bivaque-wanted-items'), '*/5 * * * *',
  'o job roda a cada cinco minutos'
);

-- ── quem recebe ─────────────────────────────────────────────────────────────
create function pg_temp.anunciar(n integer, titulo text, dono text, cidade text default '1')
returns uuid language sql as $$
  insert into public.listings (
    id, owner_user_id, kind, status, title, locality_id, published_at, category, price_cents, condition
  ) values (
    ('a0000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid,
    ('10000000-0000-4000-8000-00000000000' || dono)::uuid, 'item', 'active', titulo,
    ('00000000-0000-4000-8000-00000000000' || cidade)::uuid, now(), 'casa_moveis', 5000, 'used'
  ) returning id;
$$;
create function pg_temp.avisos(p text)
returns integer language sql stable as $$
  select count(*)::int from public.notifications
   where type = 'wanted_item' and recipient_user_id = ('10000000-0000-4000-8000-00000000000' || p)::uuid;
$$;

insert into public.recommendation_requests (id, author_id, locality_id, title, body, created_at, is_resolved, is_deleted)
values
  ('b0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000001', 'Procuro berço', 'x', now() - interval '3 days', false, false),
  ('b0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000001', 'Quero comprar berço usado', 'x', now() - interval '2 days', false, false),
  ('b0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003',
   '00000000-0000-4000-8000-000000000002', 'Procuro berço', 'x', now() - interval '3 days', false, false),
  ('b0000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004',
   '00000000-0000-4000-8000-000000000001', 'Procuro berço', 'x', now() - interval '3 days', true, false),
  ('b0000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000001', 'Procuro berço', 'x', now() - interval '3 days', false, false);

select pg_temp.anunciar(1, 'Berço branco', '2');

insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
select is(private.dispatch_wanted_items(), 0, 'quem anuncia bloqueou: nao avisa');
delete from public.dm_blocks;
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select is(private.dispatch_wanted_items(), 0, 'quem pediu bloqueou: nao avisa');
delete from public.dm_blocks;

insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000001');
select is(private.dispatch_wanted_items(), 0, 'conta suspensa nao recebe');
delete from public.profile_suspensions;
insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000002');
select is(private.dispatch_wanted_items(), 0, 'anuncio de conta suspensa nao avisa');
delete from public.profile_suspensions;

insert into public.notification_preferences (user_id, wanted_items)
values ('10000000-0000-4000-8000-000000000001', false);
select is(private.dispatch_wanted_items(), 0, 'preferencia desligada nao recebe');
update public.notification_preferences set wanted_items = true;

update public.locality_memberships set locality_id = '00000000-0000-4000-8000-000000000002'
 where user_id = '10000000-0000-4000-8000-000000000001';
select is(private.dispatch_wanted_items(), 0, 'mudou de cidade: o pedido de la nao avisa mais');
update public.locality_memberships set locality_id = '00000000-0000-4000-8000-000000000001'
 where user_id = '10000000-0000-4000-8000-000000000001';

update public.recommendation_requests set is_deleted = true
 where author_id = '10000000-0000-4000-8000-000000000001';
select is(private.dispatch_wanted_items(), 0, 'pedido apagado nao avisa');
update public.recommendation_requests set is_deleted = false
 where author_id = '10000000-0000-4000-8000-000000000001';

select is(private.dispatch_wanted_items(), 1, 'dois pedidos iguais, um aviso so');
select is(
  (select row(recipient_user_id, action, target_type, target_id)::text
     from public.notifications where type = 'wanted_item'),
  '(10000000-0000-4000-8000-000000000001,created,listing,a0000000-0000-4000-8000-000000000001)',
  'chega a quem pediu e aponta para o anuncio'
);
select is(
  pg_temp.avisos('2') + pg_temp.avisos('3') + pg_temp.avisos('4'), 0,
  'o proprio anuncio, outra cidade e pedido resolvido nao avisam'
);
select is((select count(*)::int from public.outbox where type = 'wanted_item'), 0, 'sem escolha, nada no celular');
select is(private.dispatch_wanted_items(), 0, 'rodar de novo nao repete');

-- ── o que não serve ─────────────────────────────────────────────────────────
select pg_temp.anunciar(2, 'Mesa de jantar', '2');
select pg_temp.anunciar(3, 'Berço de outra cidade', '3', '2');
select is(private.dispatch_wanted_items(), 0, 'coisa diferente e anuncio de outra cidade nao avisam');

insert into public.listings (
  id, owner_user_id, kind, status, title, locality_id, published_at, category, price_cents, condition,
  moderation_hidden
) values
  ('a0000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000002', 'item', 'active',
   'Berço de quatro dias', '00000000-0000-4000-8000-000000000001', now() - interval '4 days', 'casa_moveis', 1, 'used', false),
  ('a0000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000002', 'item', 'paused',
   'Berço pausado', '00000000-0000-4000-8000-000000000001', now(), 'casa_moveis', 1, 'used', false);
select is(private.dispatch_wanted_items(), 0, 'anuncio antigo ou pausado nao avisa');

update public.recommendation_requests set created_at = now() + interval '1 hour'
 where author_id = '10000000-0000-4000-8000-000000000001';
select pg_temp.anunciar(4, 'Berço antes do pedido', '2');
select is(private.dispatch_wanted_items(), 0, 'anuncio que ja estava la quando ela pediu nao avisa');
update public.recommendation_requests set created_at = now() - interval '91 days'
 where author_id = '10000000-0000-4000-8000-000000000001';
select is(private.dispatch_wanted_items(), 0, 'pedido de mais de 90 dias nao avisa');
update public.recommendation_requests set created_at = now() - interval '3 days'
 where author_id = '10000000-0000-4000-8000-000000000001';

-- De saída de outra cidade ela ainda lê o que há lá, mas o pedido é daqui.
savepoint saida;
delete from public.listings where id = 'a0000000-0000-4000-8000-000000000004';
insert into public.locality_memberships (user_id, locality_id, kind, leaving_at)
values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', 'leaving', current_date + 30);
select ok(
  private.can_user_read_listing('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003'),
  'com o vinculo de saida ela abre o anuncio de la'
);
select is(private.dispatch_wanted_items(), 0, 'mas anuncio da cidade de onde saiu nao avisa');

-- O anúncio de comunidade vale pela cidade da comunidade.
insert into public.communities (id, locality_id, name, created_by, owner_user_id)
select ('c0000000-0000-4000-8000-00000000000' || n)::uuid, ('00000000-0000-4000-8000-00000000000' || n)::uuid,
       'Comunidade ' || n, '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'
  from generate_series(1, 2) n;
insert into public.community_memberships (community_id, user_id, status)
select ('c0000000-0000-4000-8000-00000000000' || n)::uuid, '10000000-0000-4000-8000-000000000001', 'approved'
  from generate_series(1, 2) n;
insert into public.listings (
  id, owner_user_id, kind, status, title, community_id, published_at, category, price_cents, condition
)
select ('a0000000-0000-4000-8000-00000000002' || n)::uuid, '10000000-0000-4000-8000-000000000002', 'item', 'active',
       'Berço da comunidade', ('c0000000-0000-4000-8000-00000000000' || n)::uuid, now(), 'casa_moveis', 1, 'used'
  from generate_series(1, 2) n;
select is(private.dispatch_wanted_items(), 1, 'da comunidade daqui avisa, da de la nao');
select is(
  (select count(*)::int from public.notifications where target_id = 'a0000000-0000-4000-8000-000000000021'), 1,
  'e e o anuncio daqui'
);
rollback to savepoint saida;

-- ── teto do dia e celular por escolha ───────────────────────────────────────
insert into public.notification_channel_preferences (user_id, notification_type, channel, enabled)
values ('10000000-0000-4000-8000-000000000001', 'wanted_items', 'push', true);
select pg_temp.anunciar(5, 'Berço cinza', '2');
select pg_temp.anunciar(6, 'Berço azul', '2');
select is(private.dispatch_wanted_items(), 2, 'no maximo tres por pessoa em 24 horas');
select is(pg_temp.avisos('1'), 3, 'e sao tres');
select is(
  (select count(*)::int from public.outbox where type = 'wanted_item' and channel = 'push'), 2,
  'quem ligou o celular recebe la tambem'
);

-- ── exclusão da conta ───────────────────────────────────────────────────────
insert into public.account_deletion_requests (user_id, requested_at, due_at)
values ('10000000-0000-4000-8000-000000000001', now() - interval '16 days', now() - interval '1 day');
select is(public.finalize_account_deletion('10000000-0000-4000-8000-000000000001'), 'purged', 'a purga conclui');
select is(
  (select count(*)::int from private.reminder_deliveries where user_id = '10000000-0000-4000-8000-000000000001'),
  0, 'e nao sobra registro'
);

select * from finish();
rollback;
