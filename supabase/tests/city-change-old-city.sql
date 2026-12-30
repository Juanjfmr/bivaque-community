-- Mudança de cidade (F10): o que a pessoa ganha na cidade nova, o que ainda
-- pode na antiga até o prazo e o que deixa de poder depois dele.
-- Fixtures: 001 e 002 em Manaus (0001); 003 na Fixture City (0002).

begin;

create extension if not exists pgtap with schema extensions;
select plan(30);

\ir fixtures/foundation.inc

update public.profiles
   set neighborhood = 'Adrianópolis', show_neighborhood = true
 where user_id = '10000000-0000-4000-8000-000000000001';

insert into public.recommendation_requests (id, author_id, locality_id, title, body, category)
values
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000001', 'Pergunta da cidade antiga',
   'Texto sintético da pergunta da cidade antiga.', 'outros'),
  ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003',
   '00000000-0000-4000-8000-000000000002', 'Pergunta da cidade nova',
   'Texto sintético da pergunta da cidade nova.', 'outros');

insert into public.listings (id, owner_user_id, kind, status, title, locality_id)
values ('b0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
        'property', 'active', 'Anúncio que já existia', '00000000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

-- ── Antes de mudar ──────────────────────────────────────────────────────────
select is_empty(
  $$ select 1 from public.recommendation_requests where id = 'a0000000-0000-4000-8000-000000000002' $$,
  'antes de mudar, a pergunta da outra cidade não aparece'
);
select throws_ok(
  $$ insert into public.recommendation_requests (author_id, locality_id, title, body, category)
     values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
             'Pergunta fora da cidade', 'Texto sintético de quem não é da cidade.', 'outros') $$,
  '42501', null, 'antes de mudar, não pergunta na outra cidade'
);

-- ── O prazo tem limites também no banco ─────────────────────────────────────
select throws_ok(
  $$ select public.declare_locality_transfer('00000000-0000-4000-8000-000000000002', current_date - 1) $$,
  '22023', 'term date out of range', 'prazo no passado é recusado'
);
select throws_ok(
  $$ select public.declare_locality_transfer('00000000-0000-4000-8000-000000000002', current_date + 181) $$,
  '22023', 'term date out of range', 'prazo acima de 180 dias é recusado'
);
select throws_ok(
  $$ select public.declare_locality_transfer('00000000-0000-4000-8000-000000000002', null) $$,
  '22023', 'term date out of range', 'prazo vazio é recusado'
);
select is(
  (select show_neighborhood from public.profiles where user_id = '10000000-0000-4000-8000-000000000001'),
  true, 'recusa não mexe no perfil'
);
select lives_ok(
  $$ select public.declare_locality_transfer('00000000-0000-4000-8000-000000000002', current_date + 180) $$,
  'prazo de 180 dias é aceito'
);

-- ── Logo depois de mudar ────────────────────────────────────────────────────
select is(
  public.get_profile_neighborhood('10000000-0000-4000-8000-000000000001'), null,
  'o bairro da cidade antiga sai do perfil'
);
select is(
  (select show_neighborhood from public.profiles where user_id = '10000000-0000-4000-8000-000000000001'),
  false, 'a exibição do bairro fica desligada'
);
select isnt_empty(
  $$ select 1 from public.recommendation_requests where id = 'a0000000-0000-4000-8000-000000000002' $$,
  'lê as perguntas da cidade nova'
);
select lives_ok(
  $$ insert into public.recommendation_requests (author_id, locality_id, title, body, category)
     values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
             'Pergunta na cidade nova', 'Texto sintético de quem acabou de mudar.', 'outros') $$,
  'pergunta na cidade nova'
);
select lives_ok(
  $$ insert into public.recommendation_requests (author_id, locality_id, title, body, category)
     values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
             'Pergunta de despedida', 'Texto sintético de quem ainda está de saída.', 'outros') $$,
  'até o prazo, ainda pergunta na cidade antiga'
);
select throws_ok(
  $$ select public.declare_locality_transfer('00000000-0000-4000-8000-000000000001', current_date + 30) $$,
  '23505', null, 'uma saída por vez: não troca de novo em seguida'
);
select results_eq(
  $$ select locality_id, kind::text, leaving_at from public.locality_memberships
      where user_id = '10000000-0000-4000-8000-000000000001' order by kind $$,
  $$ values ('00000000-0000-4000-8000-000000000002'::uuid, 'current', null::date),
            ('00000000-0000-4000-8000-000000000001'::uuid, 'leaving', current_date + 180) $$,
  'os dois vínculos registram para onde foi, de onde saiu e até quando'
);

-- ── Quem ficou não ganha a cidade nova ──────────────────────────────────────
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is_empty(
  $$ select 1 from public.recommendation_requests where locality_id = '00000000-0000-4000-8000-000000000002' $$,
  'quem ficou na cidade antiga não lê a nova'
);
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, locality_id)
     values ('10000000-0000-4000-8000-000000000002', 'property', 'active', 'De fora',
             '00000000-0000-4000-8000-000000000002') $$,
  '42501', null, 'quem ficou não anuncia na cidade nova'
);

-- ── Depois do prazo ─────────────────────────────────────────────────────────
reset role;
select is(
  (select command from cron.job where jobname = 'bivaque-locality-origins-degrade'),
  'select public.degrade_locality_origins()', 'a rotina do prazo está agendada'
);
update public.locality_memberships set leaving_at = current_date - 1
 where user_id = '10000000-0000-4000-8000-000000000001' and kind = 'leaving';
select is(public.degrade_locality_origins() >= 1, true, 'a rotina encerra a cidade antiga');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select isnt_empty(
  $$ select 1 from public.recommendation_requests where id = 'a0000000-0000-4000-8000-000000000001' $$,
  'depois do prazo, continua lendo a cidade antiga'
);
select throws_ok(
  $$ insert into public.recommendation_requests (author_id, locality_id, title, body, category)
     values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
             'Pergunta depois do prazo', 'Texto sintético de quem já saiu da cidade.', 'outros') $$,
  '42501', null, 'depois do prazo, não pergunta na cidade antiga'
);
select throws_ok(
  $$ insert into public.recommendation_replies (request_id, author_id, body)
     values ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
             'Resposta sintética depois do prazo.') $$,
  '42501', null, 'depois do prazo, não responde na cidade antiga'
);
select throws_ok(
  $$ insert into public.listings (owner_user_id, kind, status, title, locality_id)
     values ('10000000-0000-4000-8000-000000000001', 'property', 'active', 'Depois do prazo',
             '00000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'depois do prazo, não anuncia na cidade antiga'
);
select throws_ok(
  $$ insert into public.groups (name, description, visibility, locality_id, created_by, owner_user_id)
     values ('Grupo depois do prazo', 'Grupo sintético', 'public', '00000000-0000-4000-8000-000000000001',
             '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'depois do prazo, não cria grupo na cidade antiga'
);
select lives_ok(
  $$ update public.listings set title = 'Anúncio corrigido'
      where id = 'b0000000-0000-4000-8000-000000000001' $$,
  'ainda corrige o anúncio que já estava na cidade antiga'
);
select lives_ok(
  $$ insert into public.listings (id, owner_user_id, kind, status, title, locality_id)
     values ('b0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
             'property', 'active', 'Anúncio na cidade nova', '00000000-0000-4000-8000-000000000002') $$,
  'anuncia na cidade nova'
);
select throws_ok(
  $$ update public.listings set locality_id = '00000000-0000-4000-8000-000000000001'
      where id = 'b0000000-0000-4000-8000-000000000002' $$,
  '42501', 'locality is read only', 'não leva um anúncio para a cidade antiga'
);

-- ── Bloqueio e suspensão continuam valendo na cidade nova ───────────────────
select is(
  public.member_profile_shared_city('10000000-0000-4000-8000-000000000003'), 'Fixture City',
  'na cidade nova, abre o perfil de quem é de lá'
);
reset role;
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001');
set local role authenticated;
select is(
  public.member_profile_shared_city('10000000-0000-4000-8000-000000000003'), null,
  'quem bloqueou não aparece para a pessoa que chegou'
);
reset role;
insert into public.profile_suspensions (user_id) values ('10000000-0000-4000-8000-000000000001');
set local role authenticated;
select throws_ok(
  $$ insert into public.recommendation_requests (author_id, locality_id, title, body, category)
     values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
             'Pergunta de conta suspensa', 'Texto sintético de conta suspensa.', 'outros') $$,
  '42501', null, 'mudar de cidade não contorna a suspensão'
);

-- ── A função continua fechada para visitante ────────────────────────────────
reset role;
select is(
  has_function_privilege('anon', 'public.declare_locality_transfer(uuid, date)', 'execute'), false,
  'visitante não executa a mudança'
);

select * from finish();
rollback;
