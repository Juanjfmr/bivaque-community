-- Força Armada e OM autodeclaradas: leitura de terceiro pela RPC por alvo.
--
-- Decisão do dono de 25/12/2026 ("Duas chaves, no perfil"): a leitura de OUTRA
-- pessoa volta a existir, somente pela função public.profile_affiliations_for,
-- para leitor autenticado de nível 2, respeitando visibilidade do perfil,
-- bloqueios nos dois sentidos, suspensão e exclusão de conta pedida, e
-- devolvendo só o campo que o dono ligou. A tabela continua sem leitura de
-- terceiro (policy só do dono, RLS habilitada e forçada).
--
-- Onde o assert mora: a leitura de terceiro NÃO passa pela tabela; passa por
-- public.profile_affiliations_for(p_target_user_id).

begin;

create extension if not exists pgtap with schema extensions;
select plan(29);

\ir fixtures/foundation.inc

-- Cenário base:
-- 001 (member-one) já é nível 2 (verified + member_confirmation) pela foundation
-- e mora na cidade 1.
-- 002 (member-two) vira nível 1 (verified sem confirmação) e mora na cidade 1.
-- 003 (other-locality) vira nível 2 (verified + confirmação), mas mora na cidade 2.
-- 004 (hidden-member) é o alvo, mora na cidade 1.
insert into private.verification_outcomes (user_id, status, eligibility_class, checked_at)
values
  ('10000000-0000-4000-8000-000000000002', 'verified', 'veteran', now()),
  ('10000000-0000-4000-8000-000000000003', 'verified', 'veteran', now());
insert into private.member_confirmations (user_id, method)
values ('10000000-0000-4000-8000-000000000003', 'document');

-- 004 declara os dois campos, ambos desligados no início (default do banco).
insert into public.profile_affiliations (user_id, field, value, is_visible)
values
  ('10000000-0000-4000-8000-000000000004', 'armed_force', 'marinha', false),
  ('10000000-0000-4000-8000-000000000004', 'om', '1º BIS', false);

-- ── Desligado: nada volta para terceiro ────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'desligado: os dois campos ocultos não voltam para leitor nível 2 da mesma cidade'
);

-- ── Só Força ligada: volta só a Força, nunca a OM ──────────────────────────
reset role;
update public.profile_affiliations
   set is_visible = true
 where user_id = '10000000-0000-4000-8000-000000000004'
   and field = 'armed_force';

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  1,
  'só Força ligada: leitor nível 2 da mesma cidade recebe uma linha'
);
select is(
  (
    select value from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')
    where field = 'armed_force'
  ),
  'marinha',
  'só Força ligada: a Força marcada como visível volta'
);
select is(
  (
    select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')
    where field = 'om'
  ),
  0,
  'só Força ligada: a OM oculta não volta'
);

-- ── Só OM ligada: volta só a OM, nunca a Força ─────────────────────────────
reset role;
update public.profile_affiliations
   set is_visible = false
 where user_id = '10000000-0000-4000-8000-000000000004'
   and field = 'armed_force';
update public.profile_affiliations
   set is_visible = true
 where user_id = '10000000-0000-4000-8000-000000000004'
   and field = 'om';

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  1,
  'só OM ligada: leitor nível 2 da mesma cidade recebe uma linha'
);
select is(
  (
    select value from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')
    where field = 'om'
  ),
  '1º BIS',
  'só OM ligada: a OM marcada como visível volta'
);
select is(
  (
    select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')
    where field = 'armed_force'
  ),
  0,
  'só OM ligada: a Força oculta não volta'
);

-- ── Ambas ligadas: leitor nível 2 da mesma cidade lê as duas ───────────────
reset role;
update public.profile_affiliations
   set is_visible = true
 where user_id = '10000000-0000-4000-8000-000000000004';

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  2,
  'ambas ligadas: leitor nível 2 da mesma cidade recebe os dois campos'
);

-- ── Leitor nível 1 não lê ──────────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'leitor nível 1 não lê a afiliação de terceiro'
);

-- ── Outra cidade (nível 2) não lê ──────────────────────────────────────────
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'leitor nível 2 de outra cidade não lê, nem o campo visível'
);

-- ── Bloqueios nos dois sentidos ────────────────────────────────────────────
reset role;
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004');
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'bloqueio do leitor contra o alvo corta a leitura'
);

reset role;
delete from public.dm_blocks
 where blocker_user_id = '10000000-0000-4000-8000-000000000001'
   and blocked_user_id = '10000000-0000-4000-8000-000000000004';
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'bloqueio do alvo contra o leitor corta a leitura'
);

reset role;
delete from public.dm_blocks
 where blocker_user_id = '10000000-0000-4000-8000-000000000004'
   and blocked_user_id = '10000000-0000-4000-8000-000000000001';

-- ── Leitor suspenso não lê ─────────────────────────────────────────────────
insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'leitor suspenso com token válido não lê a afiliação de terceiro'
);

-- ── Alvo suspenso não é exposto ────────────────────────────────────────────
reset role;
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000001';
insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000004');
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'titular suspenso não é exposto a terceiro'
);

-- ── Exclusão de conta pedida pelo alvo não o expõe ─────────────────────────
reset role;
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000004';
insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000004', now() + interval '15 days');
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'titular com exclusão pedida e ainda não purgada não é exposto'
);

-- ── Exclusão de conta pedida pelo leitor não o deixa ler terceiro ──────────
reset role;
delete from public.account_deletion_requests where user_id = '10000000-0000-4000-8000-000000000004';
insert into public.account_deletion_requests (user_id, due_at)
values ('10000000-0000-4000-8000-000000000001', now() + interval '15 days');
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'leitor com exclusão de conta pedida não lê afiliação de terceiro'
);

reset role;
delete from public.account_deletion_requests where user_id = '10000000-0000-4000-8000-000000000001';

-- ── Dono lê as próprias linhas; terceiro não lista a tabela ────────────────
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);

select is(
  (
    select count(*)::int from public.profile_affiliations
    where user_id = '10000000-0000-4000-8000-000000000004'
  ),
  2,
  'o dono lê os dois campos, inclusive os ocultos'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations),
  0,
  'a tabela não é listável por terceiro: nenhuma linha alheia (RLS por dono)'
);

select throws_ok(
  $$ insert into public.profile_affiliations (user_id, field, value, is_visible)
     values ('10000000-0000-4000-8000-000000000004', 'om', 'invadido', true) $$,
  null, null,
  'terceiro não declara afiliacao no perfil alheio'
);

-- ── anon não lê a tabela nem executa a RPC ─────────────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'anon', true);

select throws_ok(
  $$ select count(*) from public.profile_affiliations $$,
  null, null,
  'anon não lê a tabela de afiliacao'
);

select throws_ok(
  $$ select * from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004') $$,
  '42501', null,
  'anon não executa a leitura por alvo'
);

-- ── Grants: authenticated executa a RPC; RLS continua habilitada e forçada ──
reset role;

select ok(
  has_function_privilege('authenticated', 'public.profile_affiliations_for(uuid)', 'execute'),
  'authenticated executa a leitura por alvo (decisão de 25/12)'
);

select ok(
  (select relrowsecurity and relforcerowsecurity from pg_class
   where oid = 'public.profile_affiliations'::regclass),
  'profile_affiliations continua com RLS habilitada e forçada'
);

-- ── Apagar remove de verdade: some para o terceiro E para o dono ───────────
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);

delete from public.profile_affiliations
 where user_id = '10000000-0000-4000-8000-000000000004';

select is(
  (
    select count(*)::int from public.profile_affiliations
    where user_id = '10000000-0000-4000-8000-000000000004'
  ),
  0,
  'apagar remove a linha: o próprio dono lê 0'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(
  (select count(*)::int from public.profile_affiliations_for('10000000-0000-4000-8000-000000000004')),
  0,
  'e o terceiro tambem le 0: o valor virou inalcancavel'
);

-- ── D2: a lista de campos e a Força são fechadas no banco ──────────────────
reset role;

select throws_ok(
  $$ insert into public.profile_affiliations (user_id, field, value, is_visible)
     values ('10000000-0000-4000-8000-000000000002', 'patente', 'capitao', true) $$,
  null, null,
  'campo fora de armed_force/om é recusado pelo banco'
);

select throws_ok(
  $$ insert into public.profile_affiliations (user_id, field, value, is_visible)
     values ('10000000-0000-4000-8000-000000000002', 'armed_force', 'fuzileiros', true) $$,
  null, null,
  'Força Armada fora do enum é recusada pelo banco'
);

-- A8: a OM não aceita posto, patente nem endereço (D2 mantém isso fora).
select throws_ok(
  $$ insert into public.profile_affiliations (user_id, field, value, is_visible)
     values ('10000000-0000-4000-8000-000000000002', 'om', 'Capitao, Rua das Flores 120', true) $$,
  null, null,
  'OM com posto e endereço é recusada pelo banco'
);

-- ── CPF na OM é barrado no banco ──────────────────────────────────────────
reset role;
select throws_ok(
  $$insert into public.profile_affiliations (user_id, field, value)
    values ('10000000-0000-4000-8000-000000000001', 'om', '111.222.333-44')$$,
  '23514',
  null,
  'OM com número de CPF é recusada pelo banco'
);

select * from finish();
rollback;
