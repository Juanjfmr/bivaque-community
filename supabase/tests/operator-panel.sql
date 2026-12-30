begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
\ir fixtures/foundation.inc

insert into public.operators(auth_user_id) values ('10000000-0000-4000-8000-000000000002');
delete from public.outbox;

-- Fila: um caso de cada tipo, com o prazo de ajuda na frente dos sem prazo.
insert into private.verification_documents(id,user_id,storage_object_path,mime_type,expires_at)
  values ('24000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000005','synthetic/document.pdf','application/pdf',now()+interval '7 days');
insert into public.support_tickets(id,user_id,email,topic,body)
  select '25000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
    'sintetico@example.invalid', (enum_range(null::public.support_ticket_topic))[1], 'Pedido sintético de ajuda';
insert into public.reports(id,reporter_user_id,target_type,target_id,reason)
  values ('26000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
    'post','27000000-0000-4000-8000-000000000001','motivo sintético');

select is((select count(*)::int from public.outbox where type='operator_notice'), 1,
  'vários itens novos geram um só aviso pendente');
select is((select recipient || payload::text from public.outbox where type='operator_notice'),
  'operator{}', 'aviso não leva dado pessoal');
update public.outbox set status='sent' where type='operator_notice';
insert into public.reports(reporter_user_id,target_type,target_id,reason)
  values ('10000000-0000-4000-8000-000000000001','post','27000000-0000-4000-8000-000000000002','outro');
select is((select count(*)::int from public.outbox where type='operator_notice' and status='pending'), 1,
  'depois de enviado, item novo gera outro aviso');
select ok(private.outbox_delivery_allowed('email','operator','operator_notice','{}'),
  'aviso ao operador é entregável');

set local role service_role;
select is((select array_agg(kind order by ord) from (
    select kind, row_number() over () as ord from public.operator_queue('10000000-0000-4000-8000-000000000002')
  ) q where kind in ('document','support','report')),
  array['report','report','support','document'], 'prazo de 24h antes do de 48h e do documento de 7 dias');
select is((select due_at from public.operator_queue('10000000-0000-4000-8000-000000000002')
  where kind='document'), now()+interval '7 days', 'documento vence quando o arquivo vence');
select is((select due_at - created_at from public.operator_queue('10000000-0000-4000-8000-000000000002')
  where id='26000000-0000-4000-8000-000000000001'), interval '24 hours', 'denúncia tem prazo de 24h');
select throws_ok($$select * from public.operator_queue('10000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'membro comum não lê a fila');
select throws_ok($$select * from public.operator_search_members('10000000-0000-4000-8000-000000000001','abc')$$,
  '42501', null, 'membro comum não busca');
select throws_ok($$select public.operator_read_member('10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000005')$$, '42501', null, 'membro comum não lê ficha');
select throws_ok($$select * from public.operator_case_history('10000000-0000-4000-8000-000000000001',
  array['10000000-0000-4000-8000-000000000005'::uuid])$$, '42501', null, 'membro comum não lê histórico');
reset role;
select is((select count(*)::int from public.operator_actions where action like 'member.%'), 0,
  'recusa não registra leitura');

create temp table alvo as select id, email from auth.users where id='10000000-0000-4000-8000-000000000001';
grant select on alvo to service_role;
set local role service_role;
select is((select user_id from public.operator_search_members('10000000-0000-4000-8000-000000000002',
  (select upper(email) from alvo))), '10000000-0000-4000-8000-000000000001'::uuid, 'busca por e-mail exato');
select is((select count(*)::int from public.operator_search_members('10000000-0000-4000-8000-000000000002',
  '%%%')), 0, 'curinga é texto comum');
reset role;
insert into auth.users(id, email)
  select ('2a000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
         'busca' || g || '@example.invalid' from generate_series(1, 25) g;
insert into public.profiles(user_id, display_name)
  select ('2a000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
         case when g = 25 then 'Zulmira Teste' else 'Ana Zulmira ' || g end
    from generate_series(1, 25) g
  on conflict (user_id) do update set display_name = excluded.display_name;
set local role service_role;
select is((select array_agg(display_name) from (select display_name, row_number() over () n
    from public.operator_search_members('10000000-0000-4000-8000-000000000002','zulmira')) q where n = 1),
  array['Zulmira Teste'], 'quem começa pelo termo vem primeiro');
select is((select count(*)::int from public.operator_search_members(
    '10000000-0000-4000-8000-000000000002','zulmira')), 21, 'o 21º sinaliza que há mais');
reset role;
delete from public.operator_actions where action='member.search'
  and id = (select id from public.operator_actions where action='member.search' limit 1);
delete from public.operator_actions where action='member.search'
  and id = (select id from public.operator_actions where action='member.search' limit 1);
set local role service_role;
select throws_ok($$select * from public.operator_search_members('10000000-0000-4000-8000-000000000002','ab')$$,
  '22023', null, 'nome curto recusado');
select is((select array_agg(k order by k) from jsonb_object_keys(public.operator_read_member(
    '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001')) k),
  array['cases','city','content','deletion','display_name','family','history_target_ids','joined_at',
    'reports','signup','suspension','user_id','verification'], 'ficha tem só a lista fechada');
select is((public.operator_read_member('10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001')->'reports'->>'made')::int, 2, 'conta denúncias feitas');
select is((select array_agg(k order by k) from (select distinct jsonb_object_keys(c) k
    from jsonb_array_elements(public.operator_read_member('10000000-0000-4000-8000-000000000002',
      '10000000-0000-4000-8000-000000000001')->'cases') c) x),
  array['created_at','id','kind','relation','status','subject'], 'casos da ficha sem texto livre');
select is((select count(*)::int from jsonb_array_elements(public.operator_read_member(
    '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001')->'cases')), 3,
  'ficha lista o chamado e as duas denúncias');
select is(public.operator_read_member('10000000-0000-4000-8000-000000000002',
  '99999999-0000-4000-8000-000000000000'), null, 'conta inexistente');
select lives_ok($$select public.operator_suspend_account('10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002','motivo sintético',3)$$, 'suspende');
select isnt(public.operator_read_member('10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001')->'suspension', 'null'::jsonb, 'ficha mostra a suspensão');
select is((select array_agg(action) from public.operator_case_history('10000000-0000-4000-8000-000000000002',
  array['10000000-0000-4000-8000-000000000001'::uuid])), array['suspension_applied'],
  'histórico traz a ação e omite leituras');
reset role;
select is((select count(*)::int from public.operator_actions where action='member.view'), 5,
  'cada leitura de ficha existente é registrada');
select is((select count(*)::int from public.operator_actions where action='member.search'
  and reason is null), 2, 'busca registrada sem o termo');

insert into public.arrival_guide_entries(id,locality_id,category,name,source,status)
  select '28000000-0000-4000-8000-000000000001', id, 'school', 'Escola sintética', 'manual', 'pending'
    from public.localities limit 1;
update public.arrival_guide_entries set status='approved',
  reviewed_by='10000000-0000-4000-8000-000000000002', reviewed_at=now()
  where id='28000000-0000-4000-8000-000000000001';
set local role service_role;
select is((select array_agg(action) from public.operator_case_history('10000000-0000-4000-8000-000000000002',
  array['28000000-0000-4000-8000-000000000001'::uuid])), array['guide_entry_approved'],
  'decisão do Guia entra no histórico');
reset role;

-- Mais de 100 falhas temporárias não empurram o documento para fora, e nada some.
insert into auth.users(id, email)
  select ('29000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
         'falha' || g || '@example.invalid' from generate_series(1, 120) g;
insert into private.verification_outcomes(user_id, status)
  select ('29000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'temporary_error'
    from generate_series(1, 120) g
  on conflict (user_id) do update set status = 'temporary_error';
create temp table esperado as
  select count(*)::int as n from private.verification_outcomes where status='temporary_error';
grant select on esperado to service_role;
set local role service_role;
select is((select count(*)::int from public.operator_queue('10000000-0000-4000-8000-000000000002')
  where kind='document'), 1, 'documento aparece na primeira página apesar das falhas');
select is((select min(priority)::int from public.operator_queue('10000000-0000-4000-8000-000000000002')
  where kind='verification'), 3, 'falha temporária fica na última faixa');
select is((select distinct temporary_failures from public.operator_queue('10000000-0000-4000-8000-000000000002')),
  (select n from esperado), 'conta todas as falhas');
select is((select count(*)::int from (
    select id from public.operator_queue('10000000-0000-4000-8000-000000000002', 100, 0)
    union select id from public.operator_queue('10000000-0000-4000-8000-000000000002', 100, 100)) q),
  (select distinct total from public.operator_queue('10000000-0000-4000-8000-000000000002')),
  'as duas páginas somam o total');
select throws_ok($$select * from public.operator_queue('10000000-0000-4000-8000-000000000002', 100, -1)$$,
  '22023', null, 'deslocamento negativo recusado');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select throws_ok($$select * from public.operator_queue('10000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'sessão autenticada não chama RPC de serviço');
set local role anon;
select throws_ok($$select * from public.operator_queue('10000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'anônimo não lê a fila');
select throws_ok($$select public.operator_read_member('10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001')$$, '42501', null, 'anônimo não lê ficha');
reset role;
select * from finish();
rollback;
