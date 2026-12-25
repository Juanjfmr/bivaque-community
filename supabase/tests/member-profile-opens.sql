-- public.member_profile_opens: a porta do perfil de outra pessoa
-- (GET /api/app/membros/[id]). Bloqueio em qualquer sentido e suspensão vigente
-- do alvo fecham o perfil; o próprio dono continua vendo o seu.
begin;

create extension if not exists pgtap with schema extensions;
select plan(16);

\ir fixtures/foundation.inc

-- 001 e 002 moram na cidade 1; 003 mora na cidade 2.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

select is(public.member_profile_opens('10000000-0000-4000-8000-000000000002'), true,
  'mesma cidade, sem bloqueio nem suspensão: abre');
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), true,
  'o próprio dono abre o seu perfil');
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000003'), false,
  'outra cidade: não abre');
select is(public.member_profile_opens('10000000-0000-4000-8000-0000000000ff'), false,
  'pessoa inexistente: não abre');

-- ── Bloqueio: 001 bloqueia 002, e os dois lados deixam de ver ───────────────
reset role;
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
set local role authenticated;

select is(public.member_profile_opens('10000000-0000-4000-8000-000000000002'), false,
  'quem bloqueou não abre o perfil do bloqueado');
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), true,
  'quem bloqueou continua abrindo o próprio perfil');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), false,
  'quem foi bloqueado não abre o perfil de quem bloqueou');

reset role;
delete from public.dm_blocks
 where blocker_user_id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), true,
  'desfeito o bloqueio, o perfil volta a abrir');

-- ── Suspensão do alvo (001), lida por 002 ───────────────────────────────────
reset role;
insert into public.profile_suspensions (user_id, expires_at)
values ('10000000-0000-4000-8000-000000000001', null);
set local role authenticated;
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), false,
  'alvo suspenso sem prazo: não abre');

reset role;
update public.profile_suspensions set expires_at = now() + interval '1 day'
 where user_id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), false,
  'alvo com suspensão ainda no prazo: não abre');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), true,
  'dono suspenso continua abrindo o próprio perfil');

reset role;
update public.profile_suspensions set expires_at = now() - interval '1 minute'
 where user_id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), true,
  'suspensão vencida: volta a abrir');

-- ── Sem sessão e privilégios ────────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '', true);
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), false,
  'sem auth.uid(): não abre');

reset role;
select is(has_function_privilege('anon', 'public.member_profile_opens(uuid)', 'execute'), false,
  'anon não executa');
select is(has_function_privilege('service_role', 'public.member_profile_opens(uuid)', 'execute'), false,
  'service_role não executa');
select is(has_function_privilege('authenticated', 'public.member_profile_opens(uuid)', 'execute'), true,
  'authenticated executa');

select * from finish();
rollback;
