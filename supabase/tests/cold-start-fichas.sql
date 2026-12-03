begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
\ir fixtures/foundation.inc
insert into public.provider_profiles (id, owner_user_id, display_name, category, contact_phone, secondary_phone, contact_is_public, listing_source)
values ('90000000-0000-4000-8000-000000000001', null, 'Teste comunitario', 'alimentacao', '+5592999999999', '+5592888888888', true, 'seed_whatsapp');
insert into public.provider_reach (provider_id, scope_type, scope_id, source, active)
values ('90000000-0000-4000-8000-000000000001', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true);
select ok(not has_column_privilege('authenticated','public.provider_profiles','contact_phone','select') and not has_column_privilege('authenticated','public.provider_profiles','secondary_phone','select'), 'telefones indisponiveis por select direto');
select ok(not has_table_privilege('authenticated','public.provider_claim_or_removal_requests','select') and not has_table_privilege('authenticated','public.provider_claim_or_removal_requests','insert') and not has_table_privilege('anon','public.provider_claim_or_removal_requests','select'), 'pedidos indisponiveis a clientes');
select ok(not has_function_privilege('anon','public.get_provider_contact_phones(uuid)','execute'), 'anon nao executa contatos');
select ok(not has_function_privilege('authenticated','public.cold_start_claim_attempt(text)','execute') and has_function_privilege('service_role','public.cold_start_claim_attempt(text)','execute'), 'limite apenas servidor');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select count(*)::int from public.provider_profiles where id='90000000-0000-4000-8000-000000000001'),1,'membro ativo ve ficha');
select is((select contact_phone from public.get_provider_contact_phones('90000000-0000-4000-8000-000000000001')),'+5592999999999','membro ativo ve contato via RPC');
select throws_ok($$select public.create_service_request('90000000-0000-4000-8000-000000000001','Descricao do pedido')$$,'P0002','provider not found','pedido sem dono recusado');
reset role;
update public.locality_memberships set access = 'read_only' where user_id='10000000-0000-4000-8000-000000000001';
set local role authenticated;
select is((select count(*)::int from public.provider_profiles where id='90000000-0000-4000-8000-000000000001'),1,'membro read_only ve ficha');
select is((select secondary_phone from public.get_provider_contact_phones('90000000-0000-4000-8000-000000000001')),'+5592888888888','membro read_only ve contato');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select is((select count(*)::int from public.provider_profiles where id='90000000-0000-4000-8000-000000000001'),0,'outra cidade nao ve ficha');
select is((select count(*)::int from public.get_provider_contact_phones('90000000-0000-4000-8000-000000000001')),0,'outra cidade nao ve contatos');
reset role;
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid='public.provider_claim_or_removal_requests'::regclass),'pedidos com RLS forcada');
select * from finish();
rollback;
