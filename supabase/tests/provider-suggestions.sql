begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select plan(57);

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
select extensions.dblink_connect('provider_suggestion_race', 'dbname=' || current_database());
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
reset role;
reset lock_timeout;
select extensions.dblink_disconnect('provider_suggestion_race');

select ok((select relrowsecurity and relforcerowsecurity from pg_class
  where oid = 'private.provider_suggestions'::regclass), 'RLS habilitada e forçada na fila');
select ok(not (select public from storage.buckets where id = 'provider-suggestion-photos'), 'bucket de sugestões privado');

set local role anon;
select throws_ok($$ select pg_temp.sugerir(1) $$, '42501', null, 'anônimo não pode enviar pela RPC');
select throws_ok($$ select * from public.read_my_provider_suggestions() $$, '42501', null, 'anônimo não lê andamento');
select throws_ok($$ select * from public.operator_list_provider_suggestions(pg_temp.operador()) $$, '42501', null, 'anônimo não lê fila');
reset role;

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
reset role;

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
reset role;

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
reset role;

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
reset role;

-- Interleaving depois das travas: uma carga criou ficha entre envio e decisão.
-- Remover essa ficha grava oposição e impede publicação, inclusive com correção.
select public.import_cold_start_provider('0800 000 0004', null, 'Carga de teste', 'alimentacao',
  null, null, null, 0, array['Flores'], pg_temp.cidade());
insert into public.provider_claim_or_removal_requests(id, provider_id, action, requester_contact)
select '92000000-0000-4000-8000-000000000001', id, 'remove', 'contato@example.invalid'
from public.provider_profiles where display_name = 'Carga de teste';
select ok(public.decide_provider_business_request(pg_temp.operador(),
  '92000000-0000-4000-8000-000000000001', 'remove'), 'remoção vence a corrida e grava oposição');
select is(public.operator_decide_provider_suggestion(pg_temp.operador(),
  (select id from private.provider_suggestions where phone = '+558000000004'), 'publish',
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

select * from finish();
rollback;
