begin;
create extension if not exists pgtap with schema extensions;
select plan(68);
\ir fixtures/foundation.inc
insert into private.verification_outcomes (user_id, status, eligibility_class, checked_at) values
  ('10000000-0000-4000-8000-000000000002', 'verified', 'veteran', now()),
  ('10000000-0000-4000-8000-000000000003', 'verified', 'veteran', now());
insert into private.member_confirmations (user_id, method) values
  ('10000000-0000-4000-8000-000000000002', 'document'),
  ('10000000-0000-4000-8000-000000000003', 'document');
insert into public.provider_profiles (id, owner_user_id, display_name, category, contact_phone, secondary_phone, contact_is_public, listing_source)
values ('90000000-0000-4000-8000-000000000001', null, 'Teste comunitario', 'alimentacao', '+5592999999999', '+5592988888888', true, 'seed_whatsapp');
insert into public.provider_reach (provider_id, scope_type, scope_id, source, active)
values ('90000000-0000-4000-8000-000000000001', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true);
select ok(not has_column_privilege('authenticated','public.provider_profiles','contact_phone','select') and not has_column_privilege('authenticated','public.provider_profiles','secondary_phone','select'), 'telefones indisponiveis por select direto');
select ok(not has_table_privilege('authenticated','public.provider_claim_or_removal_requests','select') and not has_table_privilege('authenticated','public.provider_claim_or_removal_requests','insert') and not has_table_privilege('anon','public.provider_claim_or_removal_requests','select'), 'pedidos indisponiveis a clientes');
select ok(not has_table_privilege('anon','private.cold_start_suppressed_phones','select,insert,update,delete') and not has_table_privilege('authenticated','private.cold_start_suppressed_phones','select,insert,update,delete'), 'hash do telefone suprimido fora do alcance de clientes');
select ok(not has_function_privilege('anon','public.get_provider_contact_phones(uuid)','execute'), 'anon nao executa contatos');
select ok(not has_function_privilege('authenticated','public.cold_start_claim_attempt(text)','execute') and has_function_privilege('service_role','public.cold_start_claim_attempt(text)','execute'), 'limite apenas servidor');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select throws_ok($$select contact_phone from public.provider_profiles$$,'42501',null,'contato principal nao pode ser lido diretamente');
select throws_ok($$select secondary_phone from public.provider_profiles$$,'42501',null,'contato secundario nao pode ser lido diretamente');
select throws_ok($$select id from public.provider_claim_or_removal_requests$$,'42501',null,'autenticado nao le pedidos de reivindicacao');
select throws_ok($$insert into public.provider_claim_or_removal_requests (provider_id,action) values ('90000000-0000-4000-8000-000000000001','claim')$$,'42501',null,'autenticado nao escreve pedidos de reivindicacao');
select is((select count(*)::int from public.provider_profiles where id='90000000-0000-4000-8000-000000000001'),1,'membro ativo ve ficha');
select is((select contact_phone from public.get_provider_contact_phones('90000000-0000-4000-8000-000000000001')),'+5592999999999','membro ativo ve contato via RPC');
select throws_ok($$select public.create_service_request('90000000-0000-4000-8000-000000000001','Descricao do pedido')$$,'P0002','provider not found','pedido sem dono recusado');
reset role;
set local role anon;
select throws_ok($$select id from public.provider_profiles$$,'42501',null,'anon nao ve fichas');
select throws_ok($$select id from public.provider_claim_or_removal_requests$$,'42501',null,'anon nao le pedidos de reivindicacao');
select throws_ok($$insert into public.provider_claim_or_removal_requests (provider_id,action) values ('90000000-0000-4000-8000-000000000001','claim')$$,'42501',null,'anon nao escreve pedidos de reivindicacao');
reset role;
update public.locality_memberships set access = 'read_only' where user_id='10000000-0000-4000-8000-000000000001';
set local role authenticated;
select is((select count(*)::int from public.provider_profiles where id='90000000-0000-4000-8000-000000000001'),1,'membro read_only ve ficha');
select is((select secondary_phone from public.get_provider_contact_phones('90000000-0000-4000-8000-000000000001')),'+5592988888888','membro read_only ve contato');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select is((select count(*)::int from public.provider_profiles where id='90000000-0000-4000-8000-000000000001'),0,'outra cidade nao ve ficha');
select is((select count(*)::int from public.get_provider_contact_phones('90000000-0000-4000-8000-000000000001')),0,'outra cidade nao ve contatos');
reset role;
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.provider_claim_or_removal_requests'::regclass),'pedidos com RLS forcada');

select ok(not has_column_privilege('authenticated','public.provider_profiles','listing_source','insert')
  and not has_column_privilege('authenticated','public.provider_profiles','claimed_at','update')
  and not has_column_privilege('authenticated','public.provider_profiles','secondary_phone','update'), 'colunas novas nao sao gravaveis por cliente');
select ok(not has_function_privilege('authenticated','public.remove_cold_start_provider(uuid)','execute')
  and not has_function_privilege('authenticated','public.attach_cold_start_provider_photo(uuid,text,integer)','execute'), 'operacoes de carga sao exclusivas do servidor');
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.provider_favorites'::regclass), 'favoritos com RLS forcada');
select ok(not has_table_privilege('anon','public.provider_favorites','select') and not has_table_privilege('authenticated','public.provider_favorites','update'), 'favoritos sem acesso anonimo ou update');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select lives_ok($$insert into public.provider_favorites(provider_id) values ('90000000-0000-4000-8000-000000000001')$$,'membro salva negocio visivel');
select is((select count(*)::int from public.provider_favorites),1,'favorito proprio visivel');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select is((select count(*)::int from public.provider_favorites),0,'favorito alheio oculto');
select throws_ok($$insert into public.provider_favorites(provider_id) values ('90000000-0000-4000-8000-000000000001')$$,'42501',null,'outra cidade nao salva');
reset role;
select set_config('test.import_id', public.import_cold_start_provider('+5592977777777', '+5592966666666', 'Loja Teste', 'alimentacao', null, null, null, 0, '{}', '00000000-0000-4000-8000-000000000001')::text, true);
select ok(current_setting('test.import_id') <> '', 'importacao cria ficha');
select is((select contact_phone from public.provider_profiles where id=current_setting('test.import_id')::uuid), '+5592977777777', 'telefone importado e armazenado em E.164');
select ok(public.import_cold_start_provider('92999999999', null, 'Duplicado', 'alimentacao', null, null, null, 0, '{}', '00000000-0000-4000-8000-000000000002') is null, 'telefone legado com DDI coincide com nacional');
select is(public.import_cold_start_provider('+5592977777777', '+5592966666666', 'Mudanca ignorada', 'alimentacao', null, null, null, 0, '{}', '00000000-0000-4000-8000-000000000001'), current_setting('test.import_id')::uuid, 'importacao repetida retorna a mesma ficha');
select ok(public.attach_cold_start_provider_photo(current_setting('test.import_id')::uuid, 'teste/foto.jpg', 0), 'foto vinculada');
select ok(public.attach_cold_start_provider_photo(current_setting('test.import_id')::uuid, 'teste/foto.jpg', 0), 'foto repetida aceita');
select is((select count(*)::int from public.provider_portfolio_photos where provider_id=current_setting('test.import_id')::uuid),1,'foto nao duplicada');
select set_config('test.photo_reservation', public.reserve_cold_start_provider_photo(current_setting('test.import_id')::uuid, 'teste/reserva-finalizada.jpg', 1)::text, true);
select ok(current_setting('test.photo_reservation') <> '', 'reserva duravel criada antes do upload');
select ok(not public.finalize_cold_start_provider_photo(current_setting('test.photo_reservation')::uuid), 'nao finaliza upload ausente');
insert into storage.objects(bucket_id, name) values ('provider-photos', 'teste/reserva-finalizada.jpg');
select ok(public.finalize_cold_start_provider_photo(current_setting('test.photo_reservation')::uuid), 'finaliza foto existente');
select ok(public.finalize_cold_start_provider_photo(current_setting('test.photo_reservation')::uuid), 'finalizacao repetida idempotente');
select ok(public.reserve_cold_start_provider_photo(current_setting('test.import_id')::uuid, 'teste/outro-caminho.jpg', 1) is null, 'posicao anexada nao e duplicada');
select set_config('test.pending_reservation', public.reserve_cold_start_provider_photo(current_setting('test.import_id')::uuid, 'teste/upload-tardio.jpg', 2)::text, true);
select ok(current_setting('test.pending_reservation') <> '', 'reserva pendente criada');
select ok(public.remove_cold_start_provider(current_setting('test.import_id')::uuid), 'remocao de ficha comunitaria');
select ok(not public.finalize_cold_start_provider_photo(current_setting('test.pending_reservation')::uuid), 'remocao impede anexar upload tardio');
select is((select count(*)::int from public.list_abandoned_cold_start_photos(null) where photo_path = 'teste/upload-tardio.jpg'),1,'varredura encontra reserva abandonada');
select is((select count(*)::int from public.list_abandoned_cold_start_photos(null) where photo_path = 'teste/upload-tardio.jpg'),1,'varredura repetida mantem tombstone para upload tardio');
select ok(public.import_cold_start_provider('+5592966666666', null, 'Loja Teste', 'alimentacao', null, null, null, 0, '{}', '00000000-0000-4000-8000-000000000001') is null and
  not public.attach_cold_start_provider_photo(current_setting('test.import_id')::uuid, 'teste/foto.jpg', 0), 'supressao impede reimportar telefone secundario ou anexar foto');

select is((select count(*)::int from private.cold_start_photo_deletions where photo_path = 'teste/foto.jpg'),1,'remocao preserva caminho em fila privada para exclusao no Storage');

select ok(not has_table_privilege('service_role','public.provider_claim_or_removal_requests','insert')
  and has_function_privilege('service_role','public.submit_provider_claim_or_removal(uuid,uuid,text,text,text)','execute')
  and not has_function_privilege('authenticated','public.submit_provider_claim_or_removal(uuid,uuid,text,text,text)','execute'), 'pedido so entra pela RPC de servidor');
select lives_ok($$select public.submit_provider_claim_or_removal('10000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000001','claim','contato@example.invalid',null)$$, 'membro autorizado solicita');
select is((select count(*)::int from public.provider_claim_or_removal_requests where provider_id='90000000-0000-4000-8000-000000000001'),1,'pedido autorizado gravado');
select public.submit_provider_claim_or_removal('10000000-0000-4000-8000-000000000003','90000000-0000-4000-8000-000000000001','remove','contato@example.invalid',null);
select is((select count(*)::int from public.provider_claim_or_removal_requests where provider_id='90000000-0000-4000-8000-000000000001'),1,'outra cidade nao gera pedido');
insert into public.profile_suspensions(user_id) values ('10000000-0000-4000-8000-000000000002');
select public.submit_provider_claim_or_removal('10000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000001','remove','contato@example.invalid',null);
select is((select count(*)::int from public.provider_claim_or_removal_requests where provider_id='90000000-0000-4000-8000-000000000001'),1,'conta suspensa nao gera pedido');
select public.submit_provider_claim_or_removal('10000000-0000-4000-8000-000000000002',current_setting('test.import_id')::uuid,'remove','contato@example.invalid',null);
select is((select count(*)::int from public.provider_claim_or_removal_requests where provider_id=current_setting('test.import_id')::uuid),0,'ficha removida nao recebe pedido');
select is(current_setting('request.jwt.claim.sub',true),'10000000-0000-4000-8000-000000000003','identidade original restaurada');

select set_config('test.import_0800', public.import_cold_start_provider('08001234567', null, 'Servico de teste', 'alimentacao', null, null, null, 0, '{}', '00000000-0000-4000-8000-000000000001')::text, true);
select ok(current_setting('test.import_0800') <> '' and (select contact_phone from public.provider_profiles where id=current_setting('test.import_0800')::uuid) = '+558001234567', '0800 importado em E.164');
select public.remove_cold_start_provider(current_setting('test.import_0800')::uuid);
select ok(public.import_cold_start_provider('08001234567', null, 'Servico de teste', 'alimentacao', null, null, null, 0, '{}', '00000000-0000-4000-8000-000000000001') is null, 'hash do 0800 impede reimportacao');

select ok(to_regclass('public.provider_profiles_active_contact_phone_idx') is null
  and to_regclass('public.provider_profiles_contact_phone_active_uq') is not null
  and (select indexdef ~ 'WHERE .*contact_is_public = true' and indexdef ~ 'is_deleted = false'
        from pg_indexes
        where schemaname = 'public' and indexname = 'provider_profiles_contact_phone_active_uq'),
  'nao existe indice global; o unico de telefone e o parcial em telefone publico de fichas ativas');
select throws_ok($$insert into public.provider_profiles (owner_user_id, display_name, category, contact_phone, contact_is_public) values ('10000000-0000-4000-8000-000000000004', 'Negocio de teste', 'alimentacao', '+5592999999999', true)$$, '23505', null, 'telefone publico ativo de outro titular e recusado sem revelar o numero');
select throws_ok($$insert into public.provider_profiles (owner_user_id, display_name, category, contact_phone, contact_is_public) values ('10000000-0000-4000-8000-000000000005', 'Outro negocio', 'alimentacao', '+5592999999999', true)$$, '23505', null, 'segundo titular com o mesmo contato publico tambem recusado');
select lives_ok($$insert into public.provider_profiles (id, owner_user_id, display_name, category, contact_phone, contact_is_public) values ('90000000-0000-4000-8000-000000000003', null, 'Negocio privado', 'alimentacao', '+5592999999999', false)$$, 'telefone privado repetido nao e bloqueado pelo indice');
select ok(public.import_cold_start_provider('92988888888', null, 'Duplicado secundario', 'alimentacao', null, null, null, 0, '{}', '00000000-0000-4000-8000-000000000001') is null, 'seed detecta contato secundario em formato canonico');
select ok((select position('cold-start-provider-import' in prosrc) > 0 from pg_proc where oid='private.lock_cold_start_phone_write()'::regprocedure), 'escritas de telefone compartilham lock do seed');

-- Retenção depois da remoção: a ficha perde os dados pessoais, o pedido perde
-- contato e nota, e só o SHA-256 do telefone continua no schema private.
insert into public.provider_profiles (id, owner_user_id, display_name, category, contact_phone, secondary_phone, bio, instagram_handle, external_url, contact_is_public, listing_source)
values ('90000000-0000-4000-8000-000000000002', null, 'Ficha removível', 'alimentacao', '92955554444', '92955553333', 'Descrição', '@ficticio', 'https://example.invalid/site', true, 'seed_whatsapp');
insert into public.provider_claim_or_removal_requests (provider_id, action, requester_contact, note)
values ('90000000-0000-4000-8000-000000000002', 'remove', 'contato@example.invalid', 'nota do pedido');
-- A nota é fixture: o gatilho de inserção exige sessão e alcance, que não são o
-- caminho sob teste aqui (o alvo é o que a remoção apaga).
alter table public.provider_neighbor_notes disable trigger provider_neighbor_notes_before_insert;
insert into public.provider_neighbor_notes (provider_id, locality_id, author_user_id, body)
values ('90000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'nota ficticia da vizinhanca');
alter table public.provider_neighbor_notes enable trigger provider_neighbor_notes_before_insert;
select is((select count(*)::int from public.provider_neighbor_notes where provider_id = '90000000-0000-4000-8000-000000000002'), 1, 'nota da vizinhanca existe antes da remocao');
select ok(public.remove_cold_start_provider('90000000-0000-4000-8000-000000000002'), 'remoção concluída para retenção');
select ok((select is_deleted and display_name = 'Removido' and bio is null and contact_phone is null
    and secondary_phone is null and instagram_handle is null and external_url is null and contact_is_public = false
  from public.provider_profiles where id = '90000000-0000-4000-8000-000000000002'),
  'remoção apaga nome, telefones, instagram, link e descrição');
select ok(exists (select 1 from private.cold_start_suppressed_phones where phone_hash = extensions.digest('+5592955554444', 'sha256'))
  and exists (select 1 from private.cold_start_suppressed_phones where phone_hash = extensions.digest('+5592955553333', 'sha256'))
  and not exists (select 1 from public.provider_profiles where contact_phone = '+5592955554444' or secondary_phone = '+5592955553333'),
  'só o hash sha256 dos telefones permanece');
select ok((select status = 'resolved' and requester_contact is null and note is null
  from public.provider_claim_or_removal_requests where provider_id = '90000000-0000-4000-8000-000000000002'),
  'pedido perde contato e nota depois da remoção');
select is((select count(*)::int from public.provider_neighbor_notes where provider_id = '90000000-0000-4000-8000-000000000002'), 0, 'remoção apaga as notas da vizinhança');

select * from finish();
rollback;
