begin;
create extension if not exists pgtap with schema extensions;
select plan(107);

\ir fixtures/foundation.inc

insert into auth.users(id, email) values
  ('10000000-0000-4000-8000-000000000006', 'familia-ficha@example.invalid'),
  ('10000000-0000-4000-8000-0000000000d1', 'operador@example.invalid');
insert into public.operators(auth_user_id) values ('10000000-0000-4000-8000-0000000000d1');
insert into public.locality_memberships(user_id, locality_id)
values ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001');

insert into public.provider_profiles(id, display_name, category, listing_source, seed_referrals_count)
values
  ('90000000-0000-4000-8000-000000000001', 'Ficha comunitaria', 'alimentacao', 'seed_whatsapp', 91),
  ('90000000-0000-4000-8000-000000000002', 'Outra ficha comunitaria', 'alimentacao', 'seed_whatsapp', 0);
insert into public.provider_reach(provider_id, scope_type, scope_id, source, active)
values
  ('90000000-0000-4000-8000-000000000001', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true),
  ('90000000-0000-4000-8000-000000000002', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true);

create function pg_temp.agir(p_pessoa text)
returns void language plpgsql as $$
begin
  reset role;
  if p_pessoa = 'anon' then
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claim.role', 'anon', true);
    set local role anon;
  else
    perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-0000000000' || p_pessoa, true);
    perform set_config('request.jwt.claim.role', 'authenticated', true);
    set local role authenticated;
  end if;
end;
$$;

create function pg_temp.ficha()
returns uuid language sql immutable as $$ select '90000000-0000-4000-8000-000000000001'::uuid $$;

create function pg_temp.outra_ficha()
returns uuid language sql immutable as $$ select '90000000-0000-4000-8000-000000000002'::uuid $$;

create function pg_temp.pagina()
returns jsonb language sql as $$ select public.read_provider_referrals(pg_temp.ficha()) $$;

create function pg_temp.vincular(inv uuid, titular uuid, familiar uuid)
returns void language plpgsql as $$
begin
  insert into private.family_invitations (
    id, inviter_user_id, token_digest, invitee_email_digest, expires_at, status,
    accepted_by_user_id, accepted_at
  ) values (inv, titular, decode(repeat(replace(inv::text, '-', ''), 2), 'hex'), decode(repeat('f1', 32), 'hex'),
    now() + interval '1 day', 'accepted', familiar, now());
  insert into private.family_account_links(invitation_id, holder_user_id, family_user_id)
  values (inv, titular, familiar);
end;
$$;

select ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.provider_referrals'::regclass),
  'RLS habilitada e forcada'
);
select pg_temp.agir('anon');
select throws_ok($$ select public.read_provider_referrals(pg_temp.ficha()) $$,
  '42501', null, 'anon nao chama a RPC');
select throws_ok($$ select * from public.provider_referrals $$,
  '42501', null, 'anon nao le a tabela');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$,
  '42501', 'permission denied for function add_provider_referral', 'anon nao indica');
select throws_ok($$ select public.edit_provider_referral(pg_temp.ficha(), 'Nota', false) $$,
  '42501', 'permission denied for function edit_provider_referral', 'anon nao edita');
select throws_ok($$ select public.withdraw_provider_referral(pg_temp.ficha()) $$,
  '42501', 'permission denied for function withdraw_provider_referral', 'anon nao retira');
select throws_ok($$ select public.report_provider_referral_note(pg_temp.ficha(), pg_temp.ficha(), 'Revisar') $$,
  '42501', 'permission denied for function report_provider_referral_note', 'anon nao denuncia');
select throws_ok($$ select * from public.operator_provider_referral_notes(array[pg_temp.ficha()]) $$,
  '42501', 'permission denied for function operator_provider_referral_notes', 'anon nao chama RPC do operador');

select pg_temp.agir('01');
select set_config('test.ficha_propria',
  public.create_member_business_page('Ficha particular', 'alimentacao', 'Comida caseira')::text, true);
select throws_ok($$ select public.add_provider_referral(current_setting('test.ficha_propria')::uuid) $$,
  '42501', 'referral write denied', 'responsavel nao indica a propria ficha');

reset role;
select pg_temp.vincular('20000000-0000-4000-8000-0000000000f1',
  '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000006');
update public.profiles set neighborhood = 'Flores' where user_id = '10000000-0000-4000-8000-000000000002';
insert into public.neighborhoods (locality_id, name, center_lat, center_lng)
values ('00000000-0000-4000-8000-000000000001', 'Vila Militar', 0, 0)
on conflict (locality_id, name_key) do nothing;

select pg_temp.agir('06');
select throws_ok($$ select public.add_provider_referral(current_setting('test.ficha_propria')::uuid) $$,
  '42501', 'referral write denied', 'familia do responsavel nao indica');

select pg_temp.agir('02');
select is(pg_temp.pagina()->>'total', '0', 'carga inicial fica fora da contagem');
select is(pg_temp.pagina()->>'situacao', 'nenhuma', 'familia ainda nao indicou');
select is(pg_temp.pagina()->>'podeEscreverNota', 'true', 'familia sem moderacao pode escrever nota');
select throws_ok($$ select id from public.provider_referrals $$,
  '42501', null, 'autenticado nao le coluna alguma direto');
select throws_ok($$ insert into public.provider_referrals(provider_id, locality_id) values (pg_temp.ficha(), pg_temp.ficha()) $$,
  '42501', null, 'autenticado nao insere na tabela diretamente');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha(), repeat('x',281)) $$,
  '23514', null, 'banco barra 281 caracteres');
select is(public.add_provider_referral(pg_temp.ficha(), '  Boa entrega  ')->>'nota',
  'Boa entrega', 'membro ativo indica com nota aparada');
select is(pg_temp.pagina()->>'situacao', 'minha', 'autor ve sua indicacao');
select is(pg_temp.pagina() #>> '{minhaIndicacao,mostrarBairro}', 'false', 'bairro desligado por padrao');
select set_config('test.indicacao', pg_temp.pagina() #>> '{minhaIndicacao,id}', true);
select is(public.edit_provider_referral(pg_temp.ficha(), 'Bem servido', true)->>'bairro',
  'Flores', 'autor edita e libera bairro civil');
select ok((pg_temp.pagina() #>> '{indicacoes,0,dia}') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',
  'dia publico sem hora');
select set_eq($$ select jsonb_object_keys(pg_temp.pagina() #> '{indicacoes,0}') $$,
  $$ values ('id'), ('nota'), ('dia'), ('bairro') $$, 'lista publica tem quatro campos anonimos');
select throws_ok($$ select public.report_provider_referral_note(pg_temp.ficha(), current_setting('test.indicacao')::uuid, 'Minha nota') $$,
  'P0002', 'referral note not found', 'autodenuncia recusada');

reset role;
update public.profiles set neighborhood = 'Vila Militar' where user_id = '10000000-0000-4000-8000-000000000002';
select pg_temp.agir('02');
select is(pg_temp.pagina() #>> '{indicacoes,0,bairro}', null::text, 'vila militar no catalogo fica oculta');

reset role;
insert into public.dm_blocks(blocker_user_id, blocked_user_id)
values ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select pg_temp.agir('01');
select is(pg_temp.pagina() #>> '{indicacoes,0,nota}', 'Bem servido', 'bloqueio nao revela autoria por omissao');

select pg_temp.agir('04');
select lives_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$, 'outra familia pode indicar sem nota');
select is(pg_temp.pagina()->>'total', '2', 'duas familias distintas antes do vinculo');
select is(public.withdraw_provider_referral(pg_temp.ficha()), true, 'autor retira indicacao');
select is(pg_temp.pagina()->>'total', '1', 'retirada reduz o total');
select lives_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$, 'autor pode indicar de novo');

reset role;
select pg_temp.vincular('20000000-0000-4000-8000-0000000000f2',
  '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004');
select pg_temp.agir('04');
select is(pg_temp.pagina()->>'total', '1', 'vinculo posterior deduplica o total');
select is((select total from public.count_provider_referrals(array[pg_temp.ficha(), pg_temp.ficha()])),
  1, 'RPC de lote conta familia uma vez');
select is(jsonb_array_length(pg_temp.pagina()->'indicacoes'), 1, 'uma linha anonima por familia');
select is(public.withdraw_provider_referral(pg_temp.ficha()), true, 'autor retira sua linha mesmo depois do vinculo');
select is(pg_temp.pagina()->>'situacao', 'outra-da-familia', 'segunda conta so recebe estado da familia');
select is(pg_temp.pagina()->'minhaIndicacao', 'null'::jsonb, 'familiar nao recebe detalhes privados');
select is(public.edit_provider_referral(pg_temp.ficha(), 'Nao e minha', false), null::jsonb,
  'familiar nao edita voto de terceiro');
select is(public.withdraw_provider_referral(pg_temp.ficha()), false, 'familiar nao retira voto de terceiro');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$,
  '23505', 'family already referred', 'segunda conta nao duplica indicacao');

select pg_temp.agir('03');
select throws_ok($$ select pg_temp.pagina() $$, 'P0002', 'business not found', 'outra cidade nao le');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$,
  'P0002', 'business not found', 'outra cidade nao escreve');
select is((select count(*)::int from public.count_provider_referrals(array[pg_temp.ficha()])),
  0, 'lote nao revela ficha de outra cidade');
select throws_ok($$ insert into public.reports(reporter_user_id, target_type, target_id, reason)
  values(auth.uid(), 'provider_referral_note', current_setting('test.indicacao')::uuid, 'Fora da cidade') $$,
  'P0002', 'referral note not found', 'outra cidade nao denuncia nota mesmo pelo INSERT direto');

reset role;
update public.locality_memberships set access = 'read_only'
where user_id = '10000000-0000-4000-8000-000000000002';
select pg_temp.agir('02');
select is(pg_temp.pagina()->>'total', '1', 'read_only pode ler ficha comunitaria');
select is(pg_temp.pagina()->>'podeEditar', 'false', 'read_only sem permissao de editar');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$,
  '42501', 'referral write denied', 'read_only nao indica');
select throws_ok($$ select public.edit_provider_referral(pg_temp.ficha(), 'Outra', false) $$,
  '42501', 'referral write denied', 'read_only nao edita');
select throws_ok($$ select public.withdraw_provider_referral(pg_temp.ficha()) $$,
  '42501', 'referral write denied', 'read_only nao retira');

reset role;
update public.locality_memberships set access = 'active'
where user_id = '10000000-0000-4000-8000-000000000002';
insert into public.profile_suspensions(user_id) values ('10000000-0000-4000-8000-000000000004');
select pg_temp.agir('04');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$,
  '42501', 'referral write denied', 'conta suspensa nao indica');
select throws_ok($$ select public.edit_provider_referral(pg_temp.ficha(), 'Outra', false) $$,
  '42501', 'referral write denied', 'conta suspensa nao edita');
select throws_ok($$ select public.withdraw_provider_referral(pg_temp.ficha()) $$,
  '42501', 'referral write denied', 'conta suspensa nao retira');
select throws_ok($$ select public.report_provider_referral_note(pg_temp.ficha(), current_setting('test.indicacao')::uuid, 'Revisar nota') $$,
  '42501', 'referral report denied', 'conta suspensa nao denuncia nota de outra pessoa');
reset role;
delete from public.profile_suspensions where user_id = '10000000-0000-4000-8000-000000000004';
insert into public.account_deletion_requests(user_id, due_at)
values ('10000000-0000-4000-8000-000000000002', now() + interval '1 day');
select pg_temp.agir('01');
select is(pg_temp.pagina()->>'total', '0', 'exclusao pedida remove voto da leitura');
select is((select total from public.count_provider_referrals(array[pg_temp.ficha()])),
  0, 'exclusao pedida remove voto da contagem em lote');
select pg_temp.agir('02');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$,
  '42501', 'referral write denied', 'conta com exclusao pedida nao indica');
select throws_ok($$ select public.edit_provider_referral(pg_temp.ficha(), 'Outra', false) $$,
  '42501', 'referral write denied', 'conta com exclusao pedida nao edita');
reset role;
delete from public.account_deletion_requests where user_id = '10000000-0000-4000-8000-000000000002';

select pg_temp.agir('01');
select set_config('test.denuncia1',
  public.report_provider_referral_note(pg_temp.ficha(), current_setting('test.indicacao')::uuid, 'Revisar nota')::text, true);
select throws_ok($$ select public.report_provider_referral_note(pg_temp.ficha(), current_setting('test.indicacao')::uuid, 'De novo') $$,
  '23505', null, 'denuncia aberta repetida e recusada');
select throws_ok($$ select public.resolve_report(current_setting('test.denuncia1')::uuid, auth.uid(), 'hide') $$,
  '42501', null, 'membro nao modera');
select pg_temp.agir('06');
select set_config('test.denuncia2',
  public.report_provider_referral_note(pg_temp.ficha(), current_setting('test.indicacao')::uuid, 'Nova revisao')::text, true);
select throws_ok($$ select * from public.operator_provider_referral_notes(array[current_setting('test.indicacao')::uuid]) $$,
  '42501', 'permission denied for function operator_provider_referral_notes', 'membro nao chama RPC do operador');

select pg_temp.agir('02');
select is(public.withdraw_provider_referral(pg_temp.ficha()), true, 'autor retira antes da decisao de ocultar');
select is(public.add_provider_referral(pg_temp.ficha(), 'Bem servido')->>'nota',
  'Bem servido', 'autor republica a mesma nota antes da decisao de ocultar');
select set_config('test.republicada', pg_temp.pagina() #>> '{minhaIndicacao,id}', true);

reset role;
set local role service_role;
select is((select body from public.operator_provider_referral_notes(array[current_setting('test.indicacao')::uuid])),
  'Bem servido', 'service_role recebe a nota denunciada');
select is((select target_excerpt from public.list_open_reports() where id = current_setting('test.denuncia1')::uuid),
  'Bem servido', 'operador ve a nota na fila');
select lives_ok($$ select public.resolve_report(current_setting('test.denuncia1')::uuid,
  '10000000-0000-4000-8000-0000000000d1', 'hide') $$, 'operador oculta a nota');
select pg_temp.agir('02');
select is(pg_temp.pagina()->>'total', '1', 'ocultar nota preserva a indicacao');
select is(pg_temp.pagina() #>> '{minhaIndicacao,nota}', null::text, 'nem autor recebe a nota oculta');
select is(pg_temp.pagina() #>> '{minhaIndicacao,notaOcultada}', 'true', 'nota republicada tambem foi ocultada');
select is(pg_temp.pagina() #>> '{indicacoes,0,nota}', null::text, 'lista nao mostra a nota oculta');
select is(pg_temp.pagina()->>'podeEscreverNota', 'false', 'autor ve que nao pode escrever nota');
select throws_ok($$ select public.edit_provider_referral(pg_temp.ficha(), 'Republicacao', false) $$,
  '55000', 'referral note hidden', 'autor nao substitui nota ocultada');
select is(public.withdraw_provider_referral(pg_temp.ficha()), true, 'autor pode retirar voto com nota ocultada');
select is(pg_temp.pagina()->>'podeIndicar', 'true', 'autor pode indicar sem nota apos retirada');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha(), 'Bem servido') $$,
  '55000', 'referral note hidden', 'autor nao republica a nota depois da retirada');
select lives_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$,
  'autor pode votar novamente sem nota');
select is(public.withdraw_provider_referral(pg_temp.ficha()), true, 'autor libera o voto para a familia');

select pg_temp.agir('04');
select is(pg_temp.pagina()->>'podeIndicar', 'true', 'familiar pode indicar sem nota');
select is(pg_temp.pagina()->>'podeEscreverNota', 'false', 'familiar recebe apenas o veto de nota');
select is(pg_temp.pagina()->'minhaIndicacao', 'null'::jsonb, 'veto nao revela indicacao privada do autor');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha(), 'Outra nota') $$,
  '55000', 'referral note hidden', 'familiar nao contorna o veto com nota diferente');
select lives_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$, 'familiar vota sem nota');
select throws_ok($$ select public.edit_provider_referral(pg_temp.ficha(), 'Outra nota', false) $$,
  '55000', 'referral note hidden', 'familiar nao insere nota por edicao');

reset role;
set local role service_role;
select lives_ok($$ select public.resolve_report(current_setting('test.denuncia2')::uuid,
  '10000000-0000-4000-8000-0000000000d1', 'remove') $$, 'operador retira indicacao inteira');
select pg_temp.agir('01');
select is(pg_temp.pagina()->>'total', '0', 'remocao pelo operador reduz o total');
select is(pg_temp.pagina()->'indicacoes', '[]'::jsonb, 'indicacao removida sai da lista');
select pg_temp.agir('02');
select is(pg_temp.pagina()->>'podeIndicar', 'false', 'autor nao pode indicar apos remocao');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$,
  'P4101', 'family referral removed', 'banco impede nova indicacao do autor');
select pg_temp.agir('04');
select is(pg_temp.pagina()->>'podeIndicar', 'false', 'familiar nao pode indicar apos remocao');
select throws_ok($$ select public.add_provider_referral(pg_temp.ficha()) $$,
  'P4101', 'family referral removed', 'banco impede nova indicacao do familiar');

-- Uma conta apagada e uma página com mais de 20 famílias.
select pg_temp.agir('06');
select lives_ok($$ select public.add_provider_referral(pg_temp.ficha(), 'Outra familia') $$,
  'remocao nao impede nota e voto de outra familia');
reset role;
delete from private.family_account_links where family_user_id = '10000000-0000-4000-8000-000000000006';
delete from private.family_invitations where accepted_by_user_id = '10000000-0000-4000-8000-000000000006';
delete from auth.users where id = '10000000-0000-4000-8000-000000000006';
select pg_temp.agir('01');
select is(pg_temp.pagina()->>'total', '0', 'conta apagada nao conta');
reset role;
insert into auth.users(id, email)
select gen_random_uuid(), 'paginacao-' || n || '@example.invalid' from generate_series(1, 21) n;
insert into public.provider_referrals(provider_id, locality_id, author_user_id)
select pg_temp.ficha(), '00000000-0000-4000-8000-000000000001', id
from auth.users where email like 'paginacao-%@example.invalid';
select pg_temp.agir('01');
select is(jsonb_array_length(pg_temp.pagina()->'indicacoes'), 20, 'primeira pagina limitada');
select is(jsonb_array_length(public.read_provider_referrals(pg_temp.ficha(),
  (pg_temp.pagina()->>'proximo')::uuid)->'indicacoes'), 1, 'cursor retorna a linha restante');

-- A remoção antes da decisão e a mudança de raiz são provadas em outra ficha.
select pg_temp.agir('02');
select lives_ok($$ select public.add_provider_referral(pg_temp.outra_ficha(), 'Nota sem moderacao') $$,
  'autor tambem tem uma nota sem moderacao');
select is(public.withdraw_provider_referral(pg_temp.outra_ficha()), true, 'voto sem moderacao pode ser retirado');
select pg_temp.agir('04');
select set_config('test.nota_para_remover',
  public.add_provider_referral(pg_temp.outra_ficha(), 'Nota para remover')->>'id', true);
select pg_temp.agir('01');
select set_config('test.denuncia_remover', public.report_provider_referral_note(
  pg_temp.outra_ficha(), current_setting('test.nota_para_remover')::uuid, 'Revisar remocao')::text, true);
select pg_temp.agir('04');
select is(public.withdraw_provider_referral(pg_temp.outra_ficha()), true, 'autor retira antes da decisao de remover');
select is(public.add_provider_referral(pg_temp.outra_ficha(), 'Nota para remover')->>'nota',
  'Nota para remover', 'autor republica a mesma nota antes da decisao de remover');
reset role;
set local role service_role;
select lives_ok($$ select public.resolve_report(current_setting('test.denuncia_remover')::uuid,
  '10000000-0000-4000-8000-0000000000d1', 'remove') $$, 'operador remove a indicacao denunciada e republicada');
select pg_temp.agir('01');
select is(public.read_provider_referrals(pg_temp.outra_ficha())->>'total', '0', 'republicacao sai da contagem');

reset role;
delete from private.family_account_links where invitation_id = '20000000-0000-4000-8000-0000000000f2';
select pg_temp.vincular('20000000-0000-4000-8000-0000000000f3',
  '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select pg_temp.agir('01');
select throws_ok($$ select public.add_provider_referral(pg_temp.outra_ficha()) $$,
  'P4101', 'family referral removed', 'decisao acompanha a nova raiz mesmo apos a saida do autor moderado');

-- O fluxo real de exclusão desvincula a família antes de finalizar a conta.
select pg_temp.agir('02');
select public.request_account_deletion();
reset role;
update public.account_deletion_requests
set requested_at = now() - interval '16 days', due_at = now() - interval '1 day'
where user_id = '10000000-0000-4000-8000-000000000002';
set local role service_role;
select is(public.finalize_account_deletion('10000000-0000-4000-8000-000000000002'),
  'purged', 'finaliza exclusao da conta que indicou');
select is((select count(*)::int from public.operator_provider_referral_notes(array[current_setting('test.indicacao')::uuid]) where body is null),
  1, 'operador nao recebe texto da nota moderada de conta excluida');
reset role;
select is((select count(*)::int from public.provider_referrals
  where author_user_id = '10000000-0000-4000-8000-000000000002'
    and not (note_hidden or removed)), 0, 'purga apaga indicacoes sem moderacao');
select is((select count(*)::int from public.provider_referrals
  where id in (current_setting('test.indicacao')::uuid, current_setting('test.republicada')::uuid)
    and note_hidden and body is null), 2, 'purga conserva as linhas moderadas sem texto');
select ok((select removed from private.provider_referral_moderation
  where provider_id = pg_temp.ficha() and family_id = '10000000-0000-4000-8000-000000000002'),
  'purga preserva a decisao de moderacao por familia');

-- O servico nao carrega sessao de membro.
select set_config('request.jwt.claim.sub', '', true);
insert into public.provider_claim_or_removal_requests (id, provider_id, action, requester_contact, note)
values ('92000000-0000-4000-8000-000000000001', pg_temp.outra_ficha(), 'remove', 'teste@example.invalid', 'Remover ficha');
set local role service_role;
select ok(public.decide_provider_business_request('10000000-0000-4000-8000-0000000000d1',
  '92000000-0000-4000-8000-000000000001', 'remove'), 'operador remove ficha comunitaria com indicacoes');
reset role;
select is((select count(*)::int from public.provider_referrals where provider_id = pg_temp.outra_ficha()),
  0, 'remocao apaga as indicacoes da ficha comunitaria');
select ok(exists (select 1 from public.provider_referrals where provider_id = pg_temp.ficha()),
  'remocao conserva indicacoes de outras fichas');

reset role;
select * from finish();
rollback;
