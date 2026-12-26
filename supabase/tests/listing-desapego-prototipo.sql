-- Desapego como no protótipo (migration 20261225234920): quatro condições, forma
-- de pagamento, descrição opcional e até cinco fotos trocadas de uma vez.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);
\ir fixtures/foundation.inc

set local role postgres;
insert into public.listings
  (id, owner_user_id, kind, status, locality_id, category, title, description, price_cents, condition, neighborhood)
values
  ('a5000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'item', 'active',
   '00000000-0000-4000-8000-000000000001', 'casa_moveis', 'Mesa antiga', 'Mesa usada.', 65000, 'used', 'Centro');
insert into public.listings (id, owner_user_id, kind, status, title, locality_id)
values ('a5000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'property', 'active',
        'Casa', '00000000-0000-4000-8000-000000000001');
insert into public.listing_photos (listing_id, path, position)
values ('a5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001/capa.jpg', 0);

-- ── Anúncio antigo: nada se perde ────────────────────────────────────────────
select results_eq(
  $$ select condition::text, description, payment_method from public.listings
      where id = 'a5000000-0000-4000-8000-000000000001' $$,
  $$ values ('used'::text, 'Mesa usada.'::text, null::text) $$,
  'anúncio antigo mantém condição e descrição, e fica sem forma de pagamento'
);
select is(
  enum_range(null::public.listing_condition)::text,
  '{new,like_new,used,needs_repair}',
  'a condição tem as quatro faixas, na ordem da tela'
);
select ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.listings'::regclass)
  and (select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.listing_photos'::regclass),
  'RLS segue habilitada e forçada em anúncio e foto'
);
select ok(
  not has_function_privilege('anon', 'public.set_listing_photos(uuid, text[], text[])', 'execute'),
  'visitante não executa a troca de fotos'
);
select ok(
  not (select prosecdef from pg_proc where oid = 'public.set_listing_photos(uuid, text[], text[])'::regprocedure),
  'a troca de fotos roda com os privilégios de quem chama'
);

-- ── Dono: condição, pagamento e descrição ────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$ insert into public.listings
       (id, owner_user_id, kind, status, locality_id, category, title, price_cents, condition, payment_method)
     values ('a5000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'item', 'draft',
             '00000000-0000-4000-8000-000000000001', 'casa_moveis', 'Rack', 20000, 'like_new', 'pix') $$,
  'dono publica sem descrição, como novo e só Pix'
);
select lives_ok(
  $$ update public.listings set condition = 'needs_repair', payment_method = 'pix_cash_or_card'
      where id = 'a5000000-0000-4000-8000-000000000001' $$,
  'dono muda para precisa de reparo e aceita cartão'
);
select throws_ok(
  $$ update public.listings set description = '' where id = 'a5000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'descrição vazia continua recusada: sem descrição é nulo'
);
select throws_ok(
  $$ update public.listings set payment_method = 'chave: 92999990000'
      where id = 'a5000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'pagamento fora da lista é recusado, inclusive chave Pix'
);
select throws_ok(
  $$ update public.listings set price_cents = 0 where id = 'a5000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'doação não tem forma de pagamento'
);
select throws_ok(
  $$ update public.listings set payment_method = 'pix' where id = 'a5000000-0000-4000-8000-000000000002' $$,
  '23514', null, 'imóvel não tem forma de pagamento'
);
select throws_ok(
  $$ insert into public.listings
       (owner_user_id, kind, status, locality_id, category, title, price_cents)
     values ('10000000-0000-4000-8000-000000000001', 'item', 'draft',
             '00000000-0000-4000-8000-000000000001', 'outros', 'Sem condição', 100) $$,
  '23514', null, 'a condição continua obrigatória no desapego'
);

-- ── Dono: fotos ──────────────────────────────────────────────────────────────
select results_eq(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001',
       array['a5000000-0000-4000-8000-000000000001/b.jpg', 'a5000000-0000-4000-8000-000000000001/capa.jpg',
             'a5000000-0000-4000-8000-000000000001/c.jpg', 'a5000000-0000-4000-8000-000000000001/d.jpg',
             'a5000000-0000-4000-8000-000000000001/e.jpg'],
       array['a5000000-0000-4000-8000-000000000001/b.jpg', 'a5000000-0000-4000-8000-000000000001/c.jpg',
             'a5000000-0000-4000-8000-000000000001/d.jpg', 'a5000000-0000-4000-8000-000000000001/e.jpg']) $$,
  $$ values ('{}'::text[]) $$,
  'cinco fotos entram e nenhuma antiga sai'
);
select results_eq(
  $$ select path, position from public.listing_photos
      where listing_id = 'a5000000-0000-4000-8000-000000000001' order by position limit 2 $$,
  $$ values ('a5000000-0000-4000-8000-000000000001/b.jpg'::text, 0),
            ('a5000000-0000-4000-8000-000000000001/capa.jpg'::text, 1) $$,
  'a ordem recebida vira a posição: a primeira é a capa'
);
select results_eq(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001',
       array['a5000000-0000-4000-8000-000000000001/capa.jpg', 'a5000000-0000-4000-8000-000000000001/b.jpg']) $$,
  $$ values (array['a5000000-0000-4000-8000-000000000001/c.jpg', 'a5000000-0000-4000-8000-000000000001/d.jpg',
                   'a5000000-0000-4000-8000-000000000001/e.jpg']) $$,
  'trocar a capa e tirar fotos devolve só os caminhos que saíram'
);
select throws_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001',
       array['a5000000-0000-4000-8000-000000000001/c.jpg']) $$,
  '22023', 'invalid photo set', 'foto que já saiu não volta pela lista antiga de outra aba'
);
select throws_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001',
       array['a5000000-0000-4000-8000-000000000001/capa.jpg', 'a5000000-0000-4000-8000-000000000001/capa.jpg']) $$,
  '22023', 'invalid photo set', 'a mesma foto duas vezes é recusada'
);
select throws_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001',
       array['a5000000-0000-4000-8000-000000000002/x.jpg'], array['a5000000-0000-4000-8000-000000000002/x.jpg']) $$,
  '22023', 'invalid photo set', 'caminho da pasta de outro anúncio é recusado'
);
select throws_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001',
       array[null]::text[], '{}') $$,
  '22023', 'invalid photo set', 'caminho nulo é recusado'
);
select throws_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001',
       (select array_agg('a5000000-0000-4000-8000-000000000001/' || n) from generate_series(1, 6) n),
       (select array_agg('a5000000-0000-4000-8000-000000000001/' || n) from generate_series(1, 6) n)) $$,
  '22023', 'an item listing takes at most 5 photos', 'a sexta foto é recusada'
);
select is(
  (select count(*)::integer from public.listing_photos where listing_id = 'a5000000-0000-4000-8000-000000000001'),
  2, 'as recusas não mexem nas fotos gravadas'
);
select throws_ok(
  $$ insert into public.listing_photos (listing_id, path, position)
     values ('a5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001/seis.jpg', 5) $$,
  '23514', null, 'gravar direto na sexta posição do desapego também é recusado'
);
select throws_ok(
  $$ update public.listing_photos set position = 7
      where listing_id = 'a5000000-0000-4000-8000-000000000001' and position = 1 $$,
  '23514', null, 'mover para a oitava posição do desapego é recusado'
);
select lives_ok(
  $$ insert into public.listing_photos (listing_id, path, position)
     values ('a5000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000002/onze.jpg', 11) $$,
  'o imóvel continua com doze posições'
);
select throws_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000002', '{}') $$,
  '42501', null, 'a troca de fotos do desapego não alcança imóvel'
);
select lives_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000003', '{}') $$,
  'anúncio sem foto aceita conjunto vazio'
);

-- ── Outra pessoa da mesma cidade ─────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

select is(
  (select payment_method from public.listings where id = 'a5000000-0000-4000-8000-000000000001'),
  'pix_cash_or_card', 'quem lê o anúncio vê a forma de pagamento'
);
select throws_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001', '{}') $$,
  '42501', null, 'quem não é dono não troca as fotos'
);
select is(
  (select count(*)::integer from public.listing_photos where listing_id = 'a5000000-0000-4000-8000-000000000001'),
  2, 'as fotos continuam lá depois da tentativa'
);
select is_empty(
  $$ update public.listings set payment_method = 'pix', available_until = current_date + 15
      where id = 'a5000000-0000-4000-8000-000000000001' returning id $$,
  'quem não é dono não muda pagamento nem renova o prazo'
);
select is_empty(
  $$ select payment_method from public.listings where id = 'a5000000-0000-4000-8000-000000000003' $$,
  'rascunho alheio continua invisível'
);

-- ── Sem nível 2 e sem sessão ─────────────────────────────────────────────────────────────────────────────────
set local role postgres;
delete from private.member_confirmations where user_id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select throws_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001',
       array['a5000000-0000-4000-8000-000000000001/nova.jpg'], array['a5000000-0000-4000-8000-000000000001/nova.jpg']) $$,
  '42501', 'level_two_required', 'sem nível 2 o dono não coloca foto'
);
select isnt_empty(
  $$ update public.listings set available_until = current_date + 15
      where id = 'a5000000-0000-4000-8000-000000000001' returning id $$,
  'renovar o prazo não pede nível 2'
);

select set_config('request.jwt.claim.sub', '', true);
select throws_ok(
  $$ select public.set_listing_photos('a5000000-0000-4000-8000-000000000001', '{}') $$,
  '42501', 'unauthenticated', 'sem sessão não há troca de fotos'
);

set local role anon;
select throws_ok(
  $$ select payment_method from public.listings $$,
  '42501', null, 'visitante não lê a forma de pagamento'
);

select * from finish();
rollback;
