begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

\ir fixtures/foundation.inc
insert into public.operators (auth_user_id)
values ('10000000-0000-4000-8000-000000000001');
insert into public.provider_profiles (id, owner_user_id, display_name, category, listing_source, contact_phone)
values
  ('93000000-0000-4000-8000-000000000001', null, 'Loja sem conta', 'alimentacao', 'seed_whatsapp', '+5592955550001'),
  ('93000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Loja com titular', 'alimentacao', 'owner', '+5592955550001');

select ok(not has_function_privilege('anon', 'public.submit_guest_business_removal(text,text,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.submit_guest_business_removal(text,text,text)', 'execute'), 'envio só pelo servidor');
select ok(not has_function_privilege('service_role', 'private.decide_listed_business_request(uuid,uuid,text)', 'execute'), 'ramo interno fechado');

set local role service_role;
select lives_ok($$select public.submit_guest_business_removal('Loja sem conta', '+5592955550001', null)$$, 'envio aceito');
select lives_ok($$select public.submit_guest_business_removal('Outro nome', '+5592955550001', null)$$, 'repetição aceita sem erro');
select lives_ok($$select public.submit_guest_business_removal('Ainda não carregada', '+5592955550002', 'obs')$$, 'telefone sem ficha também é aceito');
select throws_ok($$select public.submit_guest_business_removal('X', '123', null)$$, '22023', 'invalid removal request', 'dados inválidos recusados');
reset role;
select is((select count(*)::int from public.provider_claim_or_removal_requests where provider_id is null), 2, 'um pedido aberto por telefone');
select ok((select not is_deleted from public.provider_profiles where id = '93000000-0000-4000-8000-000000000001'), 'o envio não remove nada');

create temporary table pedidos as
  select id, business_phone from public.provider_claim_or_removal_requests where provider_id is null;
grant select on pedidos to service_role;

set local role service_role;
select ok(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001',
  (select id from pedidos where business_phone = '+5592955550001'), 'remove'), 'operador confirma a remoção');
select ok(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001',
  (select id from pedidos where business_phone = '+5592955550002'), 'close'), 'operador encerra sem remover');
reset role;
select ok((select is_deleted from public.provider_profiles where id = '93000000-0000-4000-8000-000000000001')
  and (select not is_deleted from public.provider_profiles where id = '93000000-0000-4000-8000-000000000002'), 'sai a ficha sem conta, fica a com titular');
select is((select count(*)::int from private.cold_start_suppressed_phones
  where phone_hash in (extensions.digest('+5592955550001', 'sha256'), extensions.digest('+5592955550002', 'sha256'))), 1, 'só o telefone confirmado é barrado');
select is((select count(*)::int from public.provider_claim_or_removal_requests
  where provider_id is null and status = 'resolved' and business_name is null and business_phone is null and note is null), 2, 'decisão apaga os dados informados');

select * from finish();
rollback;
