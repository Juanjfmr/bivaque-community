begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

\ir fixtures/foundation.inc
insert into public.operators (auth_user_id)
values ('10000000-0000-4000-8000-000000000001');
insert into public.provider_profiles (id, owner_user_id, display_name, category, listing_source)
values
  ('91000000-0000-4000-8000-000000000001', null, 'Loja comunitária', 'alimentacao', 'seed_whatsapp'),
  ('91000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Loja com titular', 'alimentacao', 'owner');
insert into public.provider_claim_or_removal_requests
  (id, provider_id, action, requester_contact, note)
values
  ('92000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', 'remove', 'contato@example.invalid', 'Contato de teste'),
  ('92000000-0000-4000-8000-000000000002', '91000000-0000-4000-8000-000000000002', 'remove', 'contato@example.invalid', 'Contato de teste'),
  ('92000000-0000-4000-8000-000000000003', '91000000-0000-4000-8000-000000000001', 'claim', 'contato@example.invalid', 'Outro pedido'),
  ('92000000-0000-4000-8000-000000000005', '91000000-0000-4000-8000-000000000001', 'remove', 'contato@example.invalid', 'Outra oposição'),
  ('92000000-0000-4000-8000-000000000006', '91000000-0000-4000-8000-000000000001', 'claim', null, null);
update public.provider_claim_or_removal_requests set status = 'resolved'
  where id = '92000000-0000-4000-8000-000000000006';

select ok(not has_function_privilege('anon', 'public.decide_provider_business_request(uuid,uuid,text)', 'execute'), 'anon não pode decidir');
select ok(not has_function_privilege('authenticated', 'public.decide_provider_business_request(uuid,uuid,text)', 'execute'), 'membro não pode decidir');
select ok(not has_table_privilege('authenticated', 'public.provider_claim_or_removal_requests', 'select'), 'membro não pode ler');
select ok(not has_table_privilege('service_role', 'public.provider_claim_or_removal_requests', 'update')
  and not has_function_privilege('service_role', 'public.remove_cold_start_provider(uuid)', 'execute'), 'servidor decide pela RPC auditada');

set local role service_role;
select throws_ok($$select public.decide_provider_business_request('10000000-0000-4000-8000-000000000002', '92000000-0000-4000-8000-000000000001', 'remove')$$, '42501', 'operator required', 'identidade não operadora recusada');
select throws_ok($$select public.decide_provider_business_request(null, '92000000-0000-4000-8000-000000000001', 'remove')$$, '42501', 'operator required', 'identidade ausente recusada');
select throws_ok($$select public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'invalid')$$, '22023', 'invalid decision', 'decisão inválida recusada');
select is(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000004', 'remove'), false, 'pedido ausente não é sucesso');
select is(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000002', 'remove'), false, 'ficha com titular não é removida automaticamente');
select is(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000002', 'close'), false, 'pedido aberto ainda exige encaminhamento');
select ok(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000002', 'verify'), 'remoção com titular encaminhada');
select ok(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000002', 'verify'), 'encaminhamento repetido é seguro');
select ok(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000003', 'verify'), 'reivindicação encaminhada');
select ok(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000002', 'close'), 'atendimento externo pode ser encerrado');
select ok(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'remove'), 'operador remove ficha comunitária');
select ok(public.decide_provider_business_request('10000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'remove'), 'remoção repetida é segura');
reset role;

select ok((select is_deleted and owner_user_id is null from public.provider_profiles where id = '91000000-0000-4000-8000-000000000001'), 'ficha comunitária removida sem transferência');
select ok((select not is_deleted and owner_user_id = '10000000-0000-4000-8000-000000000002' from public.provider_profiles where id = '91000000-0000-4000-8000-000000000002'), 'ficha com titular preservada');
select is((select count(*)::int from public.provider_claim_or_removal_requests where status = 'resolved' and requester_contact is null and note is null), 5, 'encerramento e remoção descartam conteúdo e fecham pedidos associados');
select is((select count(*)::int from public.operator_actions where target_type = 'provider_business_request'
  and actor_id = '10000000-0000-4000-8000-000000000001' and reason is null), 6, 'auditoria é atribuída sem dados de contato ou duplicatas');
select results_eq(
  $$select target_id from public.operator_actions
    where target_type = 'provider_business_request' and action = 'provider_business_request_closed_by_removal'
    order by target_id$$,
  $$values ('92000000-0000-4000-8000-000000000003'::uuid), ('92000000-0000-4000-8000-000000000005'::uuid)$$,
  'cada pedido encerrado pela remoção é auditado uma vez, exceto pedido já encerrado'
);

select * from finish();
rollback;
