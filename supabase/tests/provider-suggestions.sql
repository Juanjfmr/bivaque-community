begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select plan(99);

\ir fixtures/foundation.inc

insert into auth.users(id, email) values
  ('10000000-0000-4000-8000-000000000006', 'familiar-sugestao@example.invalid'),
  ('10000000-0000-4000-8000-000000000007', 'operador-sugestao@example.invalid');
insert into public.operators(auth_user_id) values ('10000000-0000-4000-8000-000000000007');
insert into public.locality_memberships(user_id, locality_id)
values ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001');
update private.family_invitations
set status = 'accepted', accepted_by_user_id = '10000000-0000-4000-8000-000000000006', accepted_at = now()
where id = '20000000-0000-4000-8000-000000000001';
insert into private.family_account_links(invitation_id, holder_user_id, family_user_id)
values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000006');
update public.locality_memberships set access = 'read_only'
where user_id = '10000000-0000-4000-8000-000000000002';
insert into public.profile_suspensions(user_id) values ('10000000-0000-4000-8000-000000000004');

create function pg_temp.membro(p_final text)
returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-0000000000' || p_final, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end $$;

-- O serviço não carrega sessão de membro.
create function pg_temp.servico() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

create function pg_temp.operador() returns uuid language sql immutable as $$
  select '10000000-0000-4000-8000-000000000007'::uuid;
$$;

create function pg_temp.cidade() returns uuid language sql immutable as $$
  select '00000000-0000-4000-8000-000000000001'::uuid;
$$;

create function pg_temp.sugerir(p_final integer, p_foto uuid default null) returns uuid language sql as $$
  select public.submit_provider_suggestion(pg_temp.cidade(), 'Padaria Modelo',
    'alimentacao', 'Flores', '0800 000 ' || lpad(p_final::text, 4, '0'), p_foto);
$$;

-- Dois backends disputam a chave da operação real sobre fichas. Enquanto o
-- primeiro a detém, remoção e publicação no segundo aguardam em vez de avançar.
-- O dblink exige senha para quem não é superusuário: é a padrão do stack local.
select extensions.dblink_connect('provider_suggestion_race', format(
  'host=%s port=%s dbname=%s user=postgres password=postgres',
  host(inet_server_addr()), inet_server_port(), current_database()));
select extensions.dblink_exec('provider_suggestion_race', $remote$
  do $lock$ begin
    perform pg_advisory_lock(hashtextextended('cold-start-provider-import', 0));
  end $lock$;
$remote$);
set local lock_timeout = '150ms';
select throws_ok(
  $$ select public.remove_cold_start_provider('91000000-0000-4000-8000-000000000069') $$,
  '55P03', null, 'remoção aguarda a trava compartilhada'
);
select throws_ok(
  $$ select public.operator_decide_provider_suggestion(pg_temp.operador(), '91000000-0000-4000-8000-000000000069', 'publish') $$,
  '55P03', null, 'publicação aguarda a mesma trava em outro backend'
);
select pg_temp.membro('01');
select throws_ok($$ select pg_temp.sugerir(1) $$, '55P03', null, 'envio também aguarda a trava de telefone');
select pg_temp.servico();
reset lock_timeout;
select extensions.dblink_disconnect('provider_suggestion_race');

select ok((select relrowsecurity and relforcerowsecurity from pg_class
  where oid = 'private.provider_suggestions'::regclass), 'RLS habilitada e forçada na fila');
select ok(not (select public from storage.buckets where id = 'provider-suggestion-photos'), 'bucket de sugestões privado');

set local role anon;
select throws_ok($$ select pg_temp.sugerir(1) $$, '42501', null, 'anônimo não pode enviar pela RPC');
select throws_ok($$ select * from public.read_my_provider_suggestions() $$, '42501', null, 'anônimo não lê andamento');
select throws_ok($$ select * from public.operator_list_provider_suggestions(pg_temp.operador()) $$, '42501', null, 'anônimo não lê fila');
select pg_temp.servico();

select pg_temp.membro('03');
select throws_ok($$ select pg_temp.sugerir(1) $$, '42501', 'suggestion write denied', 'membro de outra cidade não envia');
select pg_temp.membro('02');
select throws_ok($$ select pg_temp.sugerir(1) $$, '42501', 'suggestion write denied', 'membro só leitura não envia');
select pg_temp.membro('04');
select throws_ok($$ select pg_temp.sugerir(1) $$, '42501', 'suggestion write denied', 'membro suspenso não envia');
select pg_temp.membro('01');
select throws_ok($$ select * from private.provider_suggestions $$, '42501', null, 'autor não lê a própria linha privada diretamente');
select throws_ok($$ select * from public.operator_read_provider_suggestion(pg_temp.operador(), gen_random_uuid()) $$,
  '42501', null, 'membro não usa identidade alheia para ler contato');
select throws_ok($$ select public.operator_decide_provider_suggestion(pg_temp.operador(), gen_random_uuid(), 'publish') $$,
  '42501', null, 'membro não usa identidade alheia para publicar');
select throws_ok($$ select pg_temp.sugerir(1, gen_random_uuid()) $$, '22023', 'invalid photo', 'envio direto não inventa um objeto sanitizado');
select pg_temp.membro('03');
select throws_ok(
  $$ select public.submit_provider_suggestion('00000000-0000-4000-8000-000000000002',
       'Teste', 'pets', 'Centro', '0800 000 0001', gen_random_uuid()) $$,
  '42501', 'level_two_required', 'nível um não pode enviar foto por RPC'
);
select pg_temp.servico();

-- A lista histórica aceita a forma nacional da supressão e a duplicata pode
-- estar em qualquer um dos telefones de uma ficha ativa.
insert into private.cold_start_suppressed_phones(phone_hash)
values (extensions.digest('08000000002', 'sha256'));
insert into public.provider_profiles(id, display_name, category, listing_source, neighborhoods_served, secondary_phone)
values ('91000000-0000-4000-8000-000000000001', 'Padaria Modelos', 'alimentacao', 'seed_directory',
        array['Flores'], '0800 000 0003');
insert into public.provider_reach(provider_id, scope_type, scope_id, source)
values ('91000000-0000-4000-8000-000000000001', 'locality', pg_temp.cidade(), 'free');

insert into storage.objects(bucket_id, name, user_metadata)
values ('provider-suggestion-photos', '91000000-0000-4000-8000-000000000002',
  jsonb_build_object('suggestionBinding', encode(extensions.digest(
    '10000000-0000-4000-8000-000000000001' || '91000000-0000-4000-8000-000000000002', 'sha256'
  ), 'hex')));

select pg_temp.membro('06');
select throws_ok($$ select pg_temp.sugerir(1, '91000000-0000-4000-8000-000000000002') $$,
  '22023', 'invalid photo', 'outro membro de nível dois não vincula a foto de um familiar');
select pg_temp.membro('01');
select is((select count(*)::int from storage.objects where bucket_id = 'provider-suggestion-photos'), 0, 'autor não lista o bucket');
select is(pg_temp.sugerir(1, '91000000-0000-4000-8000-000000000002'),
  '91000000-0000-4000-8000-000000000002'::uuid, 'nível dois envia foto validada pelo servidor');
select ok(set_config('test.sugestao.oposicao', pg_temp.sugerir(2)::text, true) is not null, 'oposição recebe recibo');
select ok(set_config('test.sugestao.ativa', pg_temp.sugerir(3)::text, true) is not null, 'duplicata em ficha recebe recibo');
select ok(set_config('test.sugestao.pendente', pg_temp.sugerir(1)::text, true) is not null, 'duplicata pendente recebe recibo');
select is((select count(*)::int from public.read_my_provider_suggestions() where not reviewed), 4, 'triagem tem o mesmo andamento para todos');
select set_eq(
  $$ select jsonb_object_keys(to_jsonb(r)) from public.read_my_provider_suggestions() r limit 6 $$,
  $$ values ('id'), ('display_name'), ('category'), ('neighborhood'), ('created_at'), ('reviewed') $$,
  'RPC de andamento só expõe os campos do recibo'
);
select pg_temp.membro('06');
select is((select count(*)::int from public.read_my_provider_suggestions()), 0, 'familiar não lê o andamento do titular');
select ok(pg_temp.sugerir(4) is not null, 'familiar consome a quinta vaga da família');
select throws_ok($$ select pg_temp.sugerir(5) $$, '54000', 'suggestion limit', 'limite diário compartilhado conta também os barrados');
select pg_temp.membro('01');
select throws_ok($$ select pg_temp.sugerir(5) $$, '54000', 'suggestion limit', 'titular também não passa da quinta vaga');
select pg_temp.servico();

select is((select count(*)::int from private.provider_suggestions where phone is not null), 2, 'triagem guarda só telefones elegíveis');
select is((select photo_path from private.provider_suggestions where id = '91000000-0000-4000-8000-000000000002'),
  '91000000-0000-4000-8000-000000000002', 'foto de análise usa chave sem id de pessoa');
select is((select count(*)::int from public.list_provider_suggestion_photo_removals()), 0, 'worker preserva foto pendente');

set local role service_role;
select throws_ok($$ select * from public.operator_list_provider_suggestions('10000000-0000-4000-8000-000000000001') $$,
  '42501', 'operator required', 'serviço não aceita um falso operador');
select throws_ok($$ select * from public.operator_read_provider_suggestion(null, gen_random_uuid()) $$,
  '42501', 'operator required', 'serviço não lê ficha sem identidade operadora');
select throws_ok($$ select public.operator_decide_provider_suggestion(null, gen_random_uuid(), 'reject') $$,
  '42501', 'operator required', 'serviço não decide sem identidade operadora');
select is((select count(*)::int from public.operator_list_provider_suggestions(pg_temp.operador())), 5, 'fila do operador tem todos os recibos pendentes');
select ok((select 'Padaria Modelos' = any(similar_names) and phone is not null
  from public.operator_read_provider_suggestion(pg_temp.operador(), '91000000-0000-4000-8000-000000000002')),
  'ficha do operador mostra contato e alerta de nome parecido');
select ok(not (select to_jsonb(r) ?| array['author_user_id', 'family_id']
  from public.operator_read_provider_suggestion(pg_temp.operador(), '91000000-0000-4000-8000-000000000002') r),
  'ficha em análise não identifica o autor');
select is(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.sugestao.oposicao')::uuid, 'publish', p_phone => '0800 000 0009'),
  false, 'corrigir o número não recupera sugestão barrada por oposição');
select ok(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.sugestao.oposicao')::uuid, 'reject'), 'operador encerra triagem sem revelar motivo');
select ok(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.sugestao.ativa')::uuid, 'reject'), 'operador encerra duplicata pela mesma decisão');
select ok(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.sugestao.pendente')::uuid, 'reject'), 'mesma decisão para duplicata pendente');
select ok(public.operator_decide_provider_suggestion(pg_temp.operador(),
  '91000000-0000-4000-8000-000000000002', 'publish', 'Padaria Modelo Revisada',
  'alimentacao', 'Centro', '0800 000 0005'), 'operador publica com correções');
select ok(public.operator_decide_provider_suggestion(pg_temp.operador(),
  '91000000-0000-4000-8000-000000000002', 'publish'), 'repetir publicação não cria ficha nem aviso duplicado');
select pg_temp.servico();

select ok((select owner_user_id is null and contact_is_public and neighborhoods_served = array['Centro']
  from public.provider_profiles where display_name = 'Padaria Modelo Revisada'
    and listing_source = 'member_suggestion' and contact_phone = '+558000000005'),
  'ficha pública sem dono, com origem, telefone e bairro corrigidos');
select is((select count(*)::int from public.provider_reach r join public.provider_profiles p on p.id = r.provider_id
  where p.listing_source = 'member_suggestion' and r.scope_type = 'locality' and r.scope_id = pg_temp.cidade()
    and r.active and r.source = 'free'), 1, 'só alcance free na cidade');
select is((select count(*)::int from private.provider_suggestions where decided_at is not null and phone is null and photo_path is null),
  4, 'decisões limpam telefone e referência da foto');
select is((select count(*)::int from public.list_provider_suggestion_photo_removals()), 1, 'worker recebe foto decidida sem esperar a margem de órfão');
select is((select count(*)::int from public.operator_actions where target_type = 'provider_suggestion' and reason is null
  and actor_id = pg_temp.operador()), 4, 'auditoria registra as duas decisões sem conteúdo nem duplicação');
select is((select count(*)::int from public.notifications where type = 'provider_suggestion_reviewed'
  and recipient_user_id = '10000000-0000-4000-8000-000000000001' and action = 'reviewed'
  and actor_user_id is null and target_type = 'provider_suggestion'), 4, 'aviso idêntico sem ator ou resultado');
select pg_temp.membro('01');
select is((select count(*)::int from public.read_my_provider_suggestions() where reviewed), 4, 'publicação e recusas têm o mesmo estado');
select pg_temp.servico();

-- Interleaving depois das travas: uma carga criou ficha entre envio e decisão.
-- Remover essa ficha grava oposição, anula a pendente de mesmo telefone e impede
-- publicação, inclusive com correção.
select public.import_cold_start_provider('0800 000 0004', null, 'Carga de teste', 'alimentacao',
  null, null, null, 0, array['Flores'], pg_temp.cidade());
select ok(set_config('test.sugestao.oposicao_posterior', (
  select id::text from private.provider_suggestions where phone = '+558000000004'
), true) is not null, 'sugestão pendente do telefone importado identificada');
insert into public.provider_claim_or_removal_requests(id, provider_id, action, requester_contact)
select '92000000-0000-4000-8000-000000000001', id, 'remove', 'contato@example.invalid'
from public.provider_profiles where display_name = 'Carga de teste';
select ok(public.decide_provider_business_request(pg_temp.operador(),
  '92000000-0000-4000-8000-000000000001', 'remove'), 'remoção vence a corrida e grava oposição');
select ok((select phone is null from private.provider_suggestions
  where id = current_setting('test.sugestao.oposicao_posterior')::uuid),
  'oposição posterior anula o telefone da sugestão pendente');
select ok((select decided_at is null from private.provider_suggestions
  where id = current_setting('test.sugestao.oposicao_posterior')::uuid),
  'oposição posterior mantém a sugestão pendente');
select is(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.sugestao.oposicao_posterior')::uuid, 'publish',
  p_phone => '0800 000 0009'), false, 'publicação revalida oposição depois da remoção e não recria ficha');

insert into public.provider_claim_or_removal_requests(id, provider_id, action, requester_contact)
select '92000000-0000-4000-8000-000000000002', id, 'remove', 'contato@example.invalid'
from public.provider_profiles where listing_source = 'member_suggestion';
select ok(public.decide_provider_business_request(pg_temp.operador(),
  '92000000-0000-4000-8000-000000000002', 'remove'), 'operador remove origem member_suggestion pelo fluxo anterior');
select ok(exists (select 1 from private.cold_start_suppressed_phones
  where phone_hash = extensions.digest('+558000000005', 'sha256')), 'remoção da nova origem grava oposição E.164');

update private.provider_suggestions set created_at = now() - interval '91 days';
select private.expire_provider_suggestions();
select is((select count(*)::int from private.provider_suggestions where decided_at is null), 0, 'expiração apaga a pendente de 90 dias');
select is((select count(*)::int from private.provider_suggestions where decided_at is not null), 4, 'conserva andamento analisado sem telefone nem foto');
select ok(pg_get_functiondef('public.remove_cold_start_provider(uuid)'::regprocedure) like '%delete from public.provider_referrals%',
  'remoção continua limpando as indicações da 3A');

-- ── Revisão 3C: reenvio de id, cota prévia, oposição, exclusão e decisões ──

insert into auth.users(id, email) values
  ('10000000-0000-4000-8000-000000000008', 'deletion-suggestion@example.invalid'),
  ('10000000-0000-4000-8000-000000000009', 'photo-reuse@example.invalid'),
  ('10000000-0000-4000-8000-000000000010', 'queue-hardening@example.invalid');
insert into public.locality_memberships(user_id, locality_id) values
  ('10000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000001');
insert into private.verification_outcomes(user_id, status, eligibility_class, checked_at) values
  ('10000000-0000-4000-8000-000000000009', 'verified', 'active_federal_military', '2026-08-02 12:00:00+00'),
  ('10000000-0000-4000-8000-000000000010', 'verified', 'active_federal_military', '2026-08-02 12:00:00+00');
insert into private.member_confirmations(user_id, method) values
  ('10000000-0000-4000-8000-000000000009', 'document'),
  ('10000000-0000-4000-8000-000000000010', 'document');

-- 1. p_photo_id já usado: mesmo 22023 para o aceito e para o barrado.
insert into storage.objects (bucket_id, name, user_metadata)
values ('provider-suggestion-photos', '91000000-0000-4000-8000-0000000000a2',
  jsonb_build_object('suggestionBinding', encode(extensions.digest(
    '10000000-0000-4000-8000-000000000009' || '91000000-0000-4000-8000-0000000000a2', 'sha256'
  ), 'hex')));

select pg_temp.membro('09');
select is(public.submit_provider_suggestion(pg_temp.cidade(), 'Padaria Foto Aceita', 'alimentacao',
  'Flores', '0800 000 0012', '91000000-0000-4000-8000-0000000000a2'),
  '91000000-0000-4000-8000-0000000000a2'::uuid, 'envio com foto aceita recebe recibo');
select throws_ok($$ select public.submit_provider_suggestion(pg_temp.cidade(), 'Padaria Foto Aceita',
  'alimentacao', 'Flores', '0800 000 0012', '91000000-0000-4000-8000-0000000000a2') $$,
  '22023', 'invalid photo', 'reenviar o id da foto aceita repete invalid photo');

select pg_temp.servico();
insert into private.cold_start_suppressed_phones(phone_hash)
values (extensions.digest('+558000000021', 'sha256'));
insert into storage.objects (bucket_id, name, user_metadata)
values ('provider-suggestion-photos', '91000000-0000-4000-8000-0000000000a3',
  jsonb_build_object('suggestionBinding', encode(extensions.digest(
    '10000000-0000-4000-8000-000000000009' || '91000000-0000-4000-8000-0000000000a3', 'sha256'
  ), 'hex')));
select pg_temp.membro('09');
select is(public.submit_provider_suggestion(pg_temp.cidade(), 'Padaria Foto Barrada', 'alimentacao',
  'Flores', '0800 000 0021', '91000000-0000-4000-8000-0000000000a3'),
  '91000000-0000-4000-8000-0000000000a3'::uuid, 'envio barrado com foto também recebe recibo');
select pg_temp.servico();
select ok((select phone is null and photo_path is null from private.provider_suggestions
  where id = '91000000-0000-4000-8000-0000000000a3'),
  'triagem descarta telefone e foto do envio barrado');
select pg_temp.membro('09');
select throws_ok($$ select public.submit_provider_suggestion(pg_temp.cidade(), 'Padaria Foto Barrada',
  'alimentacao', 'Flores', '0800 000 0021', '91000000-0000-4000-8000-0000000000a3') $$,
  '22023', 'invalid photo', 'reenviar o id do envio barrado repete o mesmo invalid photo');

select pg_temp.servico();
insert into storage.objects (bucket_id, name, user_metadata, created_at)
values ('provider-suggestion-photos', '91000000-0000-4000-8000-0000000000a4',
  jsonb_build_object('suggestionBinding', encode(extensions.digest(
    '10000000-0000-4000-8000-000000000009' || '91000000-0000-4000-8000-0000000000a4', 'sha256'
  ), 'hex')), now() - interval '11 minutes');
select pg_temp.membro('09');
select throws_ok($$ select public.submit_provider_suggestion(pg_temp.cidade(), 'Padaria Foto Velha',
  'alimentacao', 'Flores', '0800 000 0013', '91000000-0000-4000-8000-0000000000a4') $$,
  '22023', 'invalid photo', 'foto com mais de 10 minutos é recusada');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner)
  values ('provider-suggestion-photos', 'upload-direto.jpg',
          '10000000-0000-4000-8000-000000000009') $$,
  '42501', null, 'authenticated não envia direto ao bucket privado de sugestões');

-- 2. Exclusão de conta: publicação recusada sem aviso e purga apaga sugestões antes dos avisos.
select pg_temp.servico();
select pg_temp.membro('08');
select ok(set_config('test.hard.del', public.submit_provider_suggestion(pg_temp.cidade(),
  'Exclusao', 'alimentacao', 'Centro', '0800 000 0031')::text, true) is not null,
  'autor em exclusão envia antes do pedido');
select pg_temp.servico();
insert into public.notifications(recipient_user_id, type, action, target_type, target_id)
values ('10000000-0000-4000-8000-000000000008', 'provider_suggestion_reviewed', 'reviewed',
  'provider_suggestion', current_setting('test.hard.del')::uuid);
select pg_temp.membro('08');
select lives_ok($$ select public.request_account_deletion() $$,
  'titular pede exclusão com sugestão pendente');
select pg_temp.servico();
select is(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.hard.del')::uuid, 'publish'), false,
  'publicação recusada com autor em exclusão');
select is((select count(*)::int from public.provider_profiles
  where contact_phone = '+558000000031'), 0, 'recusa não cria ficha pública');
select is((select count(*)::int from public.notifications
  where recipient_user_id = '10000000-0000-4000-8000-000000000008'), 1,
  'recusa não cria aviso para o autor em exclusão');
select is((select count(*)::int from public.operator_actions
  where target_type = 'provider_suggestion'
    and target_id = current_setting('test.hard.del')::uuid), 0,
  'recusa não audita decisão inexistente');
update public.account_deletion_requests set requested_at = now() - interval '16 days', due_at = now() - interval '1 day'
 where user_id = '10000000-0000-4000-8000-000000000008';
select is(public.finalize_account_deletion('10000000-0000-4000-8000-000000000008'),
  'purged', 'purga finaliza conta com sugestão pendente');
select is((select count(*)::int from private.provider_suggestions
  where author_user_id = '10000000-0000-4000-8000-000000000008'), 0,
  'purga apaga as sugestões do autor');
select is((select count(*)::int from public.notifications
  where recipient_user_id = '10000000-0000-4000-8000-000000000008'), 0,
  'purga apaga os avisos do autor');

-- 3. Cota na conferência prévia, oposição posterior com foto e decisões opostas.
insert into storage.objects (bucket_id, name, user_metadata)
values ('provider-suggestion-photos', '91000000-0000-4000-8000-0000000000a1',
  jsonb_build_object('suggestionBinding', encode(extensions.digest(
    '10000000-0000-4000-8000-000000000010' || '91000000-0000-4000-8000-0000000000a1', 'sha256'
  ), 'hex')));
select pg_temp.membro('10');
do $$
declare v_id uuid;
begin
  v_id := public.submit_provider_suggestion('00000000-0000-4000-8000-000000000001',
    'Negocio Um', 'alimentacao', 'Centro', '0800 000 0041',
    '91000000-0000-4000-8000-0000000000a1');
  perform set_config('test.hard.s1', v_id::text, true);
end $$;
select lives_ok($$ select public.check_provider_suggestion_submission(
  '00000000-0000-4000-8000-000000000001', false) $$,
  'conferência prévia passa com menos de cinco envios');
do $$
declare v_id uuid;
  i integer;
begin
  for i in 2..5 loop
    v_id := public.submit_provider_suggestion('00000000-0000-4000-8000-000000000001',
      'Negocio ' || i::text, 'alimentacao', 'Centro', '0800 000 004' || i::text);
    perform set_config('test.hard.s' || i::text, v_id::text, true);
  end loop;
end $$;
select throws_ok($$ select public.check_provider_suggestion_submission(
  '00000000-0000-4000-8000-000000000001', false) $$,
  '54000', 'suggestion limit', 'conferência prévia barra pela cota com o mesmo limite');

select pg_temp.servico();
select ok(set_config('test.hard.import', public.import_cold_start_provider('0800 000 0041',
  null, 'Carga oposicao posterior', 'alimentacao', null, null, null, 0, array['Centro'],
  '00000000-0000-4000-8000-000000000001')::text, true) is not null,
  'carga cria ficha para a oposição posterior');
insert into public.provider_claim_or_removal_requests(id, provider_id, action, requester_contact)
values ('92000000-0000-4000-8000-0000000000a1', current_setting('test.hard.import')::uuid,
  'remove', 'contato@example.invalid');
select ok(public.decide_provider_business_request(pg_temp.operador(),
  '92000000-0000-4000-8000-0000000000a1', 'remove'), 'remoção posterior grava a oposição');
select ok((select phone is null and photo_path is null from private.provider_suggestions
  where id = current_setting('test.hard.s1')::uuid),
  'oposição posterior anula telefone e foto da pendente');
select ok((select decided_at is null from private.provider_suggestions
  where id = current_setting('test.hard.s1')::uuid),
  'oposição posterior mantém a pendente');
select pg_temp.membro('10');
select is((select count(*)::int from public.read_my_provider_suggestions()
  where id = current_setting('test.hard.s1')::uuid and not reviewed), 1,
  'oposição posterior não muda o andamento que o autor vê');
select pg_temp.servico();
select is(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.hard.s1')::uuid, 'publish'), false,
  'publicação recusa pendente esvaziada pela oposição');
select is((select count(*)::int from public.list_provider_suggestion_photo_removals()
  where photo_path = '91000000-0000-4000-8000-0000000000a1'), 1,
  'foto anulada pela oposição entra na limpeza');

select ok(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.hard.s2')::uuid, 'publish'), 'publica a primeira decisão');
select is(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.hard.s2')::uuid, 'reject'), false,
  'decisão oposta após publicar é recusada');
select ok(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.hard.s3')::uuid, 'reject'), 'recusa a primeira decisão');
select is(public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.hard.s3')::uuid, 'publish'), false,
  'decisão oposta após recusar é recusada');
select is((select count(*)::int from public.notifications
  where recipient_user_id = '10000000-0000-4000-8000-000000000010'
    and type = 'provider_suggestion_reviewed'), 2,
  'decisões opostas não geram aviso extra');
select throws_ok($$ select public.operator_decide_provider_suggestion(pg_temp.operador(),
  current_setting('test.hard.s4')::uuid, 'publish', p_neighborhood => 'A') $$,
  '22023', 'O bairro precisa ter entre 2 e 60 caracteres.',
  'publicação recusa bairro fora de 2 a 60 dizendo o campo');

-- O detalhe do erro não pode trazer a linha recusada, que mostraria a triagem.
create function pg_temp.detalhe_da_recusa(p_bairro text) returns text language plpgsql as $f$
declare v_detalhe text;
begin
  perform public.submit_provider_suggestion('00000000-0000-4000-8000-000000000001',
    'Detalhe', 'alimentacao', p_bairro, '0800 000 0054');
  return 'aceita';
exception when others then
  get stacked diagnostics v_detalhe = pg_exception_detail;
  return v_detalhe;
end $f$;
select pg_temp.membro('09');
select throws_ok($$ select public.submit_provider_suggestion(
  '00000000-0000-4000-8000-000000000001', 'Bairro curto', 'alimentacao', 'A',
  '0800 000 0051') $$,
  '22023', 'invalid suggestion', 'fila recusa bairro de um caractere');
select throws_ok($$ select public.submit_provider_suggestion(
  '00000000-0000-4000-8000-000000000001', 'Bairro longo', 'alimentacao',
  repeat('B', 61), '0800 000 0052') $$,
  '22023', 'invalid suggestion', 'fila recusa bairro com mais de 60 caracteres');
select throws_ok($$ select public.submit_provider_suggestion(
  '00000000-0000-4000-8000-000000000001', 'N', 'alimentacao', 'Flores', '0800 000 0053') $$,
  '22023', 'invalid suggestion', 'fila recusa nome curto');
select throws_ok($$ select public.submit_provider_suggestion(
  '00000000-0000-4000-8000-000000000001', 'Sem categoria', null, 'Flores', '0800 000 0053') $$,
  '22023', 'invalid suggestion', 'fila recusa categoria nula');
select throws_ok($$ select public.submit_provider_suggestion(
  '00000000-0000-4000-8000-000000000001', null, 'alimentacao', 'Flores', '0800 000 0053') $$,
  '22023', 'invalid suggestion', 'fila recusa nome nulo');
select throws_ok($$ select public.submit_provider_suggestion(
  '00000000-0000-4000-8000-000000000001', 'Sem bairro', 'alimentacao', null, '0800 000 0053') $$,
  '22023', 'invalid suggestion', 'fila recusa bairro nulo');

select is(pg_temp.detalhe_da_recusa('A'), '', 'recusa por bairro sai sem detalhe da linha');
select is(pg_temp.detalhe_da_recusa(null), '', 'recusa por nulo sai sem detalhe da linha');
select pg_temp.servico();

select * from finish();
rollback;
