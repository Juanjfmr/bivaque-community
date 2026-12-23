begin;
create extension if not exists pgtap with schema extensions;
select plan(76);
\ir fixtures/foundation.inc
\ir fixtures/communities.inc

delete from private.member_confirmations;
select is(private.access_level('10000000-0000-4000-8000-000000000001'), 1, 'titular verificado inicia no nivel 1');
select is(private.access_level('10000000-0000-4000-8000-000000000002'), 0, 'sem verificacao inicia no nivel 0');
update private.family_invitations set status = 'accepted', accepted_by_user_id = '10000000-0000-4000-8000-000000000002', accepted_at = now() where id = '20000000-0000-4000-8000-000000000001';
insert into private.family_account_links (invitation_id, holder_user_id, family_user_id) values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select is(private.access_level('10000000-0000-4000-8000-000000000002'), 1, 'familiar herda nivel 1');
insert into private.verification_outcomes (user_id, status, eligibility_class, checked_at) values
 ('10000000-0000-4000-8000-000000000002', 'verified', 'veteran', now()),
 ('10000000-0000-4000-8000-000000000003', 'verified', 'veteran', now()),
 ('10000000-0000-4000-8000-000000000004', 'verified', 'active_federal_military', now());
insert into private.member_confirmations (user_id, method) values ('10000000-0000-4000-8000-000000000002', 'document'), ('10000000-0000-4000-8000-000000000003', 'document');
select is(private.access_level('10000000-0000-4000-8000-000000000002'), 2, 'confirmacao propria prevalece sobre titular nivel 1');
delete from private.member_confirmations where user_id = '10000000-0000-4000-8000-000000000002';
insert into private.member_confirmations (user_id, method) values ('10000000-0000-4000-8000-000000000001', 'document');
select is(private.access_level('10000000-0000-4000-8000-000000000001'), 2, 'confirmacao eleva titular');
select is(private.access_level('10000000-0000-4000-8000-000000000002'), 2, 'familiar herda nivel 2');
delete from private.member_confirmations where user_id = '10000000-0000-4000-8000-000000000001';

insert into public.operators (auth_user_id) values ('10000000-0000-4000-8000-000000000001');
insert into auth.users (id, email) values ('10000000-0000-4000-8000-000000000025', 'provider-confirm@example.invalid');
insert into public.provider_accounts (auth_user_id, invited_by, community_id, locality_id) values ('10000000-0000-4000-8000-000000000025', '10000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001');
insert into public.provider_profiles (id, owner_user_id, display_name, category) values ('30000000-0000-4000-8000-000000000025', '10000000-0000-4000-8000-000000000025', 'Prestador', 'alimentacao');
insert into public.provider_reach (provider_id, scope_type, scope_id, source) values ('30000000-0000-4000-8000-000000000025', 'community', '70000000-0000-4000-8000-000000000001', 'free');
insert into public.events (id, organizer_id, locality_id, title, starts_at) values ('30000000-0000-4000-8000-000000000040', '10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'Evento', now() + interval '2 days');
insert into public.listings (id, owner_user_id, kind, status, title, description, locality_id, neighborhood, category, price_cents, condition) values
 ('a1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','item','draft','Rascunho','Descricao','00000000-0000-4000-8000-000000000001','Centro','outros',100,'used'),
 ('a1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','item','paused','Pausado','Descricao','00000000-0000-4000-8000-000000000001','Centro','outros',100,'used'),
 ('a1000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','item','active','Ativo','Descricao','00000000-0000-4000-8000-000000000001','Centro','outros',100,'used');
insert into public.listings (id, owner_user_id, kind, status, title, neighborhood, address, cep, localizacao_publica, locality_id, published_at) values
 ('a1000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','property','active','Exato','Centro','Rua A, 100','69000000','exata','00000000-0000-4000-8000-000000000001',now()),
 ('a1000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','property','active','Aproximado','Centro','Rua B, 100','69000000','aproximada','00000000-0000-4000-8000-000000000001',now()),
 ('a1000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','property','draft','Privado','Centro','Rua C, 100','69000000','exata','00000000-0000-4000-8000-000000000001',null);
insert into public.dm_conversations (id, participant_a, participant_b, context_type, context_id) values
 ('41000000-0000-4000-8000-000000000040','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','accepted_family','20000000-0000-4000-8000-000000000001'),
 ('41000000-0000-4000-8000-000000000041','10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000025','provider','30000000-0000-4000-8000-000000000025'),
 ('41000000-0000-4000-8000-000000000042','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000025','shared_group','80000000-0000-4000-8000-000000000001');
insert into private.family_invitations (id, inviter_user_id, token_digest, invitee_email_digest, expires_at) values ('50000000-0000-4000-8000-000000000040','10000000-0000-4000-8000-000000000001',decode(repeat('d1',32),'hex'),decode(repeat('d2',32),'hex'),now()+interval '7 days');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select throws_ok($$select public.open_conversation('10000000-0000-4000-8000-000000000002','accepted_family','20000000-0000-4000-8000-000000000001')$$,'42501','level_two_required','nivel 1 nao abre conversa');
select throws_ok($$select public.open_event_question('30000000-0000-4000-8000-000000000040')$$,'42501','level_two_required','nivel 1 nao pergunta no evento');
select throws_ok($$select public.create_service_request('30000000-0000-4000-8000-000000000025','Solicitacao')$$,'42501','level_two_required','nivel 1 nao cria pedido');
select throws_ok($$select public.send_conversation_message('41000000-0000-4000-8000-000000000040','Mensagem')$$,'42501','level_two_required','nivel 1 nao envia mensagem');
select throws_ok($$insert into public.listings (owner_user_id,kind,status,title,locality_id) values ('10000000-0000-4000-8000-000000000001','property','draft','Novo','00000000-0000-4000-8000-000000000001')$$,'42501','level_two_required','trigger recusa insert antes da policy');
select throws_ok($$select public.create_property_listing('{"title":"Novo","locality_id":"00000000-0000-4000-8000-000000000001"}'::jsonb,'{}'::jsonb)$$,'42501','level_two_required','nivel 1 nao cria imovel');
select throws_ok($$select public.transition_listing('a1000000-0000-4000-8000-000000000001','publish')$$,'42501','level_two_required','nivel 1 nao publica');
select throws_ok($$select public.transition_listing('a1000000-0000-4000-8000-000000000002','reactivate')$$,'42501','level_two_required','nivel 1 nao reativa');
select lives_ok($$update public.listings set title = 'Titulo editado' where id = 'a1000000-0000-4000-8000-000000000003'$$,'nivel 1 edita titulo');
select lives_ok($$select public.transition_listing('a1000000-0000-4000-8000-000000000003','pause')$$,'nivel 1 pausa');
select lives_ok($$select public.transition_listing('a1000000-0000-4000-8000-000000000003','close')$$,'nivel 1 encerra');
select isnt_empty($$select id from public.dm_conversations where id = '41000000-0000-4000-8000-000000000040'$$,'nivel 1 le conversa antiga');
select throws_ok($$select address from public.listings$$,'42501',null,'endereco direto negado');
select is(public.read_listing_address('a1000000-0000-4000-8000-000000000004'),'Rua A, 100','dono le endereco');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select is(public.read_listing_address('a1000000-0000-4000-8000-000000000004'),null,'nivel 1 nao le endereco exato');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select is(public.read_listing_address('a1000000-0000-4000-8000-000000000004'),'Rua A, 100','outra cidade le endereco exato');
select is(public.read_listing_address('a1000000-0000-4000-8000-000000000006'),null,'anuncio inacessivel nao expoe endereco');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select throws_ok($$select public.create_family_invitation(decode(repeat('a1',32),'hex'),decode(repeat('a2',32),'hex'),null,decode(repeat('a4',32),'hex'))$$,'42501','level_two_required','nivel 1 nao cria convite');
select throws_ok($$select public.resend_family_invitation('50000000-0000-4000-8000-000000000040',decode(repeat('a3',32),'hex'),decode(repeat('d2',32),'hex'),decode(repeat('a4',32),'hex'))$$,'42501','level_two_required','nivel 1 nao reenvia convite');
reset role;
insert into private.member_confirmations (user_id, method) values ('10000000-0000-4000-8000-000000000001','document');
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select lives_ok($$select public.open_conversation('10000000-0000-4000-8000-000000000002','accepted_family','20000000-0000-4000-8000-000000000001')$$,'nivel 2 abre conversa');
select lives_ok($$select public.create_service_request('30000000-0000-4000-8000-000000000025','Solicitacao')$$,'nivel 2 cria pedido');
select lives_ok($$insert into public.listings (owner_user_id,kind,status,title,locality_id) values ('10000000-0000-4000-8000-000000000001','property','draft','Novo','00000000-0000-4000-8000-000000000001')$$,'nivel 2 cria anuncio');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select is(public.read_listing_address('a1000000-0000-4000-8000-000000000004'),'Rua A, 100','nivel 2 le exata');
select is(public.read_listing_address('a1000000-0000-4000-8000-000000000005'),null,'nivel 2 nao le aproximada');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000025', true);
select lives_ok($$select public.send_conversation_message((select conversation_id from public.service_requests where requester_user_id = '10000000-0000-4000-8000-000000000001' limit 1),'Resposta')$$,'prestador responde no pedido proprio');
select lives_ok($$select public.send_conversation_message('41000000-0000-4000-8000-000000000041','Resposta')$$,'prestador responde no perfil proprio');
select throws_ok($$select public.send_conversation_message('41000000-0000-4000-8000-000000000040','Resposta')$$,'42501','not a participant','prestador nao responde conversa alheia');
select throws_ok($$select public.send_conversation_message('41000000-0000-4000-8000-000000000042','Resposta')$$,'42501','level_two_required','prestador nao responde em outro contexto');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select lives_ok($$select public.create_family_invitation(decode(repeat('a1',32),'hex'),decode(repeat('a2',32),'hex'),null,decode(repeat('a4',32),'hex'))$$,'nivel 2 cria convite');
reset role;
set local role service_role;
select throws_ok($$select public.submit_verification_document('10000000-0000-4000-8000-000000000002','002/a.pdf','application/pdf')$$,'22023','family account','familiar nao envia');
select throws_ok($$select public.replace_verification_document('10000000-0000-4000-8000-000000000002','002/a.pdf','application/pdf')$$,'22023','family account','familiar nao substitui');
select is((select count(*)::int from private.verification_documents where user_id = '10000000-0000-4000-8000-000000000002'),0,'recusas nao gravam documento');
select lives_ok($$select public.submit_verification_document('10000000-0000-4000-8000-000000000004','004/document.pdf','application/pdf')$$,'veterano nivel 1 envia documento');
select isnt_empty($$select user_id from public.list_verification_queue() where user_id = '10000000-0000-4000-8000-000000000004'$$,'veterano aparece na fila');
select throws_ok($$select public.operator_reject_pending('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','motivo')$$,'22023','user already verified; nothing to reject','nao rejeita verificado');
select throws_ok($$select public.operator_reprocess_verification('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001')$$,'22023','user already verified','nao reprocessa verificado');
select is((select status::text from private.verification_outcomes where user_id = '10000000-0000-4000-8000-000000000004'),'verified','acoes preservam verificacao');
select lives_ok($$select public.decide_verification_document((select id from private.verification_documents where user_id = '10000000-0000-4000-8000-000000000004' and review_status = 'pending'),'approved',null,'10000000-0000-4000-8000-000000000001', 'veteran')$$,'documento aprovado');
select is(public.read_access_level('10000000-0000-4000-8000-000000000004'),2,'aprovacao eleva veterano');
select is((select eligibility_class::text from private.verification_outcomes where user_id = '10000000-0000-4000-8000-000000000004'),'veteran','documento corrige classe');
select throws_ok($$select public.submit_verification_document('10000000-0000-4000-8000-000000000004','004/again.pdf','application/pdf')$$,'P0001','user is already verified','nivel 2 nao reenvia');
select throws_ok($$select public.replace_verification_document('10000000-0000-4000-8000-000000000004','004/again.pdf','application/pdf')$$,'P0001','user is already verified','nivel 2 nao substitui');
select lives_ok($$select public.submit_verification_document('10000000-0000-4000-8000-000000000005','005/document.pdf','application/pdf')$$,'pessoa nao verificada envia');
select throws_ok($$select public.decide_verification_document((select id from private.verification_documents where user_id = '10000000-0000-4000-8000-000000000005' and review_status = 'pending'),'approved',null,'10000000-0000-4000-8000-000000000001')$$,'22023','eligibility class is required','categoria obrigatoria');
select throws_ok($$select public.decide_verification_document((select id from private.verification_documents where user_id = '10000000-0000-4000-8000-000000000005' and review_status = 'pending'),'approved',null,'10000000-0000-4000-8000-000000000001','civil')$$,'22023','eligibility class is required','categoria civil recusada');
select throws_ok($$select public.decide_verification_document((select id from private.verification_documents where user_id = '10000000-0000-4000-8000-000000000005' and review_status = 'pending'),'rejected','motivo','10000000-0000-4000-8000-000000000001','veteran')$$,'22023','eligibility class is required','recusa nao aceita categoria');
select is((select review_status::text from private.verification_documents where user_id = '10000000-0000-4000-8000-000000000005'),'pending','erros nao decidem documento');
select is((select count(*)::int from private.member_confirmations where user_id = '10000000-0000-4000-8000-000000000005'),0,'erros nao confirmam');
select lives_ok($$select public.decide_verification_document((select id from private.verification_documents where user_id = '10000000-0000-4000-8000-000000000005' and review_status = 'pending'),'approved',null,'10000000-0000-4000-8000-000000000001', 'active_federal_military')$$,'nao verificado aprovado');
select is(public.read_access_level('10000000-0000-4000-8000-000000000005'),2,'aprovacao eleva nao verificado');
select is((select eligibility_class::text from private.verification_outcomes where user_id = '10000000-0000-4000-8000-000000000005'),'active_federal_military','grava ativa');
reset role;
delete from private.member_confirmations where user_id = '10000000-0000-4000-8000-000000000001';
set local role service_role;
select lives_ok($$select public.submit_verification_document('10000000-0000-4000-8000-000000000001','001/document.pdf','application/pdf')$$,'outro verificado envia');
select lives_ok($$select public.decide_verification_document((select id from private.verification_documents where user_id = '10000000-0000-4000-8000-000000000001' and review_status = 'pending'),'rejected','ilegivel','10000000-0000-4000-8000-000000000001')$$,'documento recusado');
select is((select status::text from private.verification_outcomes where user_id = '10000000-0000-4000-8000-000000000001'),'verified','recusa preserva verificacao');
select is(public.read_access_level('10000000-0000-4000-8000-000000000001'),1,'recusa preserva nivel 1');
select ok(exists (select 1 from public.outbox where type = 'verification_decision' and payload @> '{"user_id":"10000000-0000-4000-8000-000000000001","status":"rejected","still_verified":true}'::jsonb),'outbox informa verificacao preservada');
select is((select eligibility_class::text from private.verification_outcomes where user_id = '10000000-0000-4000-8000-000000000001'),'active_federal_military','recusa preserva classe');
select lives_ok($$select public.submit_verification_document('10000000-0000-4000-8000-000000000001','001/new.pdf','application/pdf')$$,'novo documento');
select lives_ok($$select public.decide_verification_document((select id from private.verification_documents where user_id = '10000000-0000-4000-8000-000000000001' and review_status = 'pending'),'approved',null,'10000000-0000-4000-8000-000000000001','military_pensioner')$$,'aprova pensionista');
select is((select eligibility_class::text from private.verification_outcomes where user_id = '10000000-0000-4000-8000-000000000001'),'military_pensioner','grava pensionista');
reset role;
select ok(to_regprocedure('public.decide_verification_document(uuid,text,text,uuid)') is null,'assinatura antiga removida');
select ok(not has_function_privilege('anon','public.decide_verification_document(uuid,text,text,uuid,text)','execute') and not has_function_privilege('authenticated','public.decide_verification_document(uuid,text,text,uuid,text)','execute'),'papeis publicos nao decidem');
select ok(not has_function_privilege('authenticated','public.read_access_level(uuid)','execute'),'authenticated nao consulta nivel arbitrario');
select ok(not has_function_privilege('anon','public.read_access_level(uuid)','execute'),'anon nao consulta nivel arbitrario');
select ok(not has_function_privilege('authenticated','private.access_level(uuid)','execute'),'authenticated nao executa helper');
select ok(not has_function_privilege('anon','private.access_level(uuid)','execute'),'anon nao executa helper');
select ok(not has_table_privilege('authenticated','private.member_confirmations','select'),'authenticated nao le confirmacoes');
select ok(not has_table_privilege('anon','private.member_confirmations','select'),'anon nao le confirmacoes');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'private.member_confirmations'::regclass),'RLS habilitada e forcada');
select ok(has_function_privilege('authenticated','public.my_access_level()','execute'),'authenticated consulta proprio nivel');
select * from finish();
rollback;
