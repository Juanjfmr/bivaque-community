-- public.member_profile_opens: a porta do perfil de outra pessoa
-- (GET /api/app/membros/[id]). Bloqueio em qualquer sentido e suspensão vigente
-- do alvo fecham o perfil; o próprio dono continua vendo o seu.
begin;

create extension if not exists pgtap with schema extensions;
select plan(39);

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

-- ── Conta confirmada e cidade em comum ──────────────────────────────────────
-- 001 tem nível 2 (foundation: verificado e confirmado); 002 ainda não tem nada.
select is(public.member_profile_is_confirmed('10000000-0000-4000-8000-000000000001'), true,
  'alvo de nível 2: conta confirmada, mesmo para leitor de nível 0');
select is(public.member_profile_shared_city('10000000-0000-4000-8000-000000000001'),
  (select city_name from public.localities where id = '00000000-0000-4000-8000-000000000001'),
  'mesma cidade: devolve o nome dela');
select is(public.member_profile_shared_city('10000000-0000-4000-8000-000000000002'),
  (select city_name from public.localities where id = '00000000-0000-4000-8000-000000000001'),
  'o próprio dono recebe a sua cidade');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is(public.member_profile_is_confirmed('10000000-0000-4000-8000-000000000002'), false,
  'alvo de nível 0: não confirmada');

reset role;
insert into private.verification_outcomes (user_id, status, eligibility_class, checked_at)
values ('10000000-0000-4000-8000-000000000002', 'verified', 'active_federal_military', now());
set local role authenticated;
select is(public.member_profile_is_confirmed('10000000-0000-4000-8000-000000000002'), false,
  'alvo de nível 1 (só CPF): não confirmada');

-- 004 é familiar de 001 e herda o nível do titular.
select is(public.member_profile_is_confirmed('10000000-0000-4000-8000-000000000004'), false,
  'antes do vínculo, o familiar não é confirmado');
reset role;
update private.family_invitations
   set status = 'accepted', accepted_by_user_id = '10000000-0000-4000-8000-000000000004', accepted_at = now()
 where id = '20000000-0000-4000-8000-000000000001';
insert into private.family_account_links (invitation_id, holder_user_id, family_user_id)
values ('20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004');
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is(public.member_profile_is_confirmed('10000000-0000-4000-8000-000000000004'), true,
  'familiar herda a confirmação do titular');

-- Outra cidade: 003 não recebe nada de 001.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select is(public.member_profile_is_confirmed('10000000-0000-4000-8000-000000000001'), false,
  'outra cidade: não diz que o alvo é confirmado');
select is(public.member_profile_shared_city('10000000-0000-4000-8000-000000000001'), null,
  'outra cidade: não devolve cidade');

-- Leitor de mudança: a cidade atual é a 2, a 1 é a de saída e a única em comum com 001.
reset role;
insert into public.locality_memberships (user_id, locality_id, kind, leaving_at)
values ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001',
  'leaving', current_date + 30);
set local role authenticated;
select is(public.member_profile_shared_city('10000000-0000-4000-8000-000000000001'),
  (select city_name from public.localities where id = '00000000-0000-4000-8000-000000000001'),
  'leitor de mudança recebe a cidade em comum, não a atual dele');
select is(public.member_profile_shared_city('10000000-0000-4000-8000-000000000003'), 'Fixture City',
  'com duas cidades em comum, vale a atual do leitor');
-- E quem vê o alvo de mudança recebe só a cidade em comum, nunca o destino dele.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select isnt(public.member_profile_shared_city('10000000-0000-4000-8000-000000000003'), 'Fixture City',
  'a outra cidade do alvo não é revelada');

-- Bloqueio e suspensão fecham as duas respostas.
reset role;
insert into public.dm_blocks (blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is(public.member_profile_is_confirmed('10000000-0000-4000-8000-000000000001'), false,
  'com bloqueio: não diz que o alvo é confirmado');
select is(public.member_profile_shared_city('10000000-0000-4000-8000-000000000001'), null,
  'com bloqueio: não devolve cidade');
reset role;
delete from public.dm_blocks where blocker_user_id = '10000000-0000-4000-8000-000000000001';
update public.profile_suspensions set expires_at = null
 where user_id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
select is(public.member_profile_is_confirmed('10000000-0000-4000-8000-000000000001'), false,
  'alvo suspenso: não diz que é confirmado');
select is(public.member_profile_shared_city('10000000-0000-4000-8000-000000000001'), null,
  'alvo suspenso: não devolve cidade');
reset role;
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;

-- ── Sem sessão e privilégios ────────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '', true);
select is(public.member_profile_opens('10000000-0000-4000-8000-000000000001'), false,
  'sem auth.uid(): não abre');
select is(public.member_profile_is_confirmed('10000000-0000-4000-8000-000000000001'), false,
  'sem auth.uid(): não diz que é confirmada');

reset role;
select is(has_function_privilege('anon', 'public.member_profile_opens(uuid)', 'execute'), false,
  'anon não executa');
select is(has_function_privilege('service_role', 'public.member_profile_opens(uuid)', 'execute'), false,
  'service_role não executa');
select is(has_function_privilege('authenticated', 'public.member_profile_opens(uuid)', 'execute'), true,
  'authenticated executa');
select is(has_function_privilege('anon', f, 'execute'), false, 'anon não executa ' || f)
from unnest(array['public.member_profile_shared_city(uuid)', 'public.member_profile_is_confirmed(uuid)']) f;
select is(has_function_privilege('service_role', f, 'execute'), false, 'service_role não executa ' || f)
from unnest(array['public.member_profile_shared_city(uuid)', 'public.member_profile_is_confirmed(uuid)']) f;
select is(has_function_privilege('authenticated', f, 'execute'), true, 'authenticated executa ' || f)
from unnest(array['public.member_profile_shared_city(uuid)', 'public.member_profile_is_confirmed(uuid)']) f;

select * from finish();
rollback;
