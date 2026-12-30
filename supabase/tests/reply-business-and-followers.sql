-- Resposta que cita negócio, contagem de quem segue e união da contagem da ficha.
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

\ir fixtures/foundation.inc

insert into auth.users(id, email) values
  ('10000000-0000-4000-8000-000000000006', 'familia-resposta@example.invalid');
insert into public.locality_memberships(user_id, locality_id) values
  ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001');

insert into public.provider_profiles(id, display_name, category, listing_source, contact_phone, contact_is_public)
values
  ('90000000-0000-4000-8000-000000000001', 'Ficha da cidade', 'alimentacao', 'seed_whatsapp', '+5592981110001', true),
  ('90000000-0000-4000-8000-000000000002', 'Ficha de outra cidade', 'alimentacao', 'seed_whatsapp', '+5592981110002', true),
  ('90000000-0000-4000-8000-000000000003', 'Ficha relatada', 'alimentacao', 'seed_whatsapp', '+5592981110003', true),
  ('90000000-0000-4000-8000-000000000004', 'Ficha apagada', 'alimentacao', 'seed_whatsapp', '+5592981110004', true);
insert into public.provider_reach(provider_id, scope_type, scope_id, source, active) values
  ('90000000-0000-4000-8000-000000000001', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true),
  ('90000000-0000-4000-8000-000000000002', 'locality', '00000000-0000-4000-8000-000000000002', 'free', true),
  ('90000000-0000-4000-8000-000000000003', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true),
  ('90000000-0000-4000-8000-000000000004', 'locality', '00000000-0000-4000-8000-000000000001', 'free', true);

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

create function pg_temp.pergunta()
returns uuid language sql immutable as $$ select '30000000-0000-4000-8000-000000000001'::uuid $$;

create function pg_temp.ficha(p_n integer)
returns uuid language sql immutable as $$ select ('90000000-0000-4000-8000-00000000000' || p_n)::uuid $$;

create function pg_temp.citar(p_ficha uuid)
returns uuid language sql as $$
  insert into public.recommendation_replies(request_id, author_id, body, provider_id)
  values (pg_temp.pergunta(), auth.uid(), 'Indico este negócio.', p_ficha) returning id
$$;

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

create function pg_temp.total(p_ficha uuid)
returns integer language sql as $$ select total from public.count_provider_referrals(array[p_ficha]) $$;

create function pg_temp.seguem()
returns integer language sql as $$
  select total from public.count_question_followers(array[pg_temp.pergunta()])
$$;

insert into public.recommendation_requests(id, author_id, locality_id, title, body)
values (pg_temp.pergunta(), '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001', 'Quem faz comida boa?', '');

-- ── privilégios ─────────────────────────────────────────────────────────────
select ok((select relrowsecurity and relforcerowsecurity from pg_class
  where oid = 'public.recommendation_replies'::regclass), 'RLS da resposta habilitada e forcada');
select ok((select relrowsecurity and relforcerowsecurity from pg_class
  where oid = 'public.recommendation_saves'::regclass), 'RLS de seguir habilitada e forcada');
select is(has_column_privilege('authenticated', 'public.recommendation_replies', 'provider_id', 'UPDATE'),
  false, 'autoria nao troca o negocio citado');
select is(has_function_privilege('authenticated', 'private.provider_indicating_families(uuid, uuid)', 'EXECUTE'),
  false, 'chave de familia nao sai do banco');
select pg_temp.agir('anon');
select throws_ok($$ select * from public.list_reply_businesses(pg_temp.pergunta()) $$,
  '42501', null, 'anonimo nao le os negocios citados');
select throws_ok($$ select * from public.count_question_followers(array[pg_temp.pergunta()]) $$,
  '42501', null, 'anonimo nao le a contagem');

-- ── citar ───────────────────────────────────────────────────────────────────
select pg_temp.agir('02');
select is(pg_temp.total(pg_temp.ficha(1)), 0, 'ficha comeca sem indicacao');
select lives_ok($$ select set_config('test.resposta', pg_temp.citar(pg_temp.ficha(1))::text, true) $$,
  'membro da cidade cita negocio da cidade');
select lives_ok($$ insert into public.recommendation_replies(request_id, author_id, body)
  values (pg_temp.pergunta(), auth.uid(), 'Resposta sem negocio') $$, 'resposta sem negocio continua valendo');
select throws_ok($$ select pg_temp.citar(pg_temp.ficha(2)) $$, '42501', null, 'negocio de outra cidade recusado');
select throws_ok($$ select pg_temp.citar('90000000-0000-4000-8000-0000000000ff') $$,
  '42501', null, 'negocio inexistente recusado');
select throws_ok($$ update public.recommendation_replies set provider_id = null
  where id = current_setting('test.resposta')::uuid $$, '42501', null, 'troca direta recusada');

reset role;
update public.provider_profiles set is_deleted = true where id = pg_temp.ficha(4);
insert into public.reports(reporter_user_id, target_type, target_id, reason, category) values
  ('10000000-0000-4000-8000-000000000004', 'provider_profile', pg_temp.ficha(3), 'Relato de seguranca', 'seguranca');
select pg_temp.agir('02');
select throws_ok($$ select pg_temp.citar(pg_temp.ficha(4)) $$, '42501', null, 'negocio apagado recusado');
select throws_ok($$ select pg_temp.citar(pg_temp.ficha(3)) $$, '42501', null, 'negocio oculto por relato recusado');
select pg_temp.agir('03');
select throws_ok($$ select pg_temp.citar(pg_temp.ficha(1)) $$, '42501', null, 'outra cidade nao cita');

-- Responsável e família dele não indicam a própria ficha.
select pg_temp.agir('01');
select set_config('test.propria',
  public.create_member_business_page('Ficha particular', 'alimentacao', 'Comida caseira')::text, true);
select throws_ok($$ select pg_temp.citar(current_setting('test.propria')::uuid) $$,
  '42501', null, 'responsavel nao cita a propria ficha');
reset role;
select pg_temp.vincular('20000000-0000-4000-8000-0000000000f1',
  '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000006');
select pg_temp.agir('06');
select throws_ok($$ select pg_temp.citar(current_setting('test.propria')::uuid) $$,
  '42501', null, 'familia do responsavel nao cita');
select pg_temp.agir('04');
select lives_ok($$ select pg_temp.citar(current_setting('test.propria')::uuid) $$, 'outra familia cita a ficha com dono');

-- ── ler o cartão ────────────────────────────────────────────────────────────
select pg_temp.agir('01');
select is((select display_name from public.list_reply_businesses(pg_temp.pergunta())
  where reply_id = current_setting('test.resposta')::uuid), 'Ficha da cidade', 'quem le a pergunta ve o negocio');
select is((select count(*) from public.list_reply_businesses(pg_temp.pergunta())), 2::bigint,
  'so respostas com negocio voltam');
select is((select count(*) from information_schema.parameters
  where specific_schema = 'public' and specific_name like 'list_reply_businesses%' and parameter_name ~ 'phone'),
  0::bigint, 'a leitura nao tem telefone');
select pg_temp.agir('03');
select is((select count(*) from public.list_reply_businesses(pg_temp.pergunta())), 0::bigint, 'outra cidade nao le');

reset role;
insert into public.dm_blocks(blocker_user_id, blocked_user_id) values
  ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
select pg_temp.agir('02');
select is((select count(*) from public.list_reply_businesses(pg_temp.pergunta())
  where display_name is null and provider_id is null), 1::bigint, 'quem bloqueou o dono nao ve o cartao');
select pg_temp.agir('04');
select is((select count(*) from public.list_reply_businesses(pg_temp.pergunta())
  where display_name is null), 0::bigint, 'terceiro continua vendo');

reset role;
update public.reports set target_id = pg_temp.ficha(1) where target_id = pg_temp.ficha(3);
select pg_temp.agir('01');
select is((select display_name from public.list_reply_businesses(pg_temp.pergunta())
  where reply_id = current_setting('test.resposta')::uuid), null, 'relato de seguranca tira o cartao');
reset role;
update public.reports set target_id = pg_temp.ficha(3) where target_id = pg_temp.ficha(1);

-- ── contagem da ficha ───────────────────────────────────────────────────────
select pg_temp.agir('02');
select is(pg_temp.total(pg_temp.ficha(1)), 1, 'citacao conta uma familia');
select lives_ok($$ select public.add_provider_referral(pg_temp.ficha(1), 'Boa comida') $$, 'pode indicar direto tambem');
select is(pg_temp.total(pg_temp.ficha(1)), 1, 'citar e indicar conta uma vez');
select is(public.read_provider_referrals(pg_temp.ficha(1))->>'total', '1', 'a pagina usa a mesma uniao');
select pg_temp.agir('04');
select lives_ok($$ select set_config('test.outra', pg_temp.citar(pg_temp.ficha(1))::text, true) $$, 'segunda familia cita');
select is(pg_temp.total(pg_temp.ficha(1)), 2, 'segunda familia soma');
select set_eq($$ select jsonb_object_keys(public.read_provider_referrals(pg_temp.ficha(1)) #> '{indicacoes,0}') $$,
  $$ values ('id'), ('nota'), ('dia'), ('bairro') $$, 'lista da ficha segue anonima');
reset role;
update public.recommendation_replies set is_deleted = true where id = current_setting('test.outra')::uuid;
select pg_temp.agir('02');
select is(pg_temp.total(pg_temp.ficha(1)), 1, 'resposta removida pela moderacao sai da contagem');
reset role;
insert into private.provider_referral_moderation(provider_id, family_id, removed)
values (pg_temp.ficha(1), '10000000-0000-4000-8000-000000000002', true);
select pg_temp.agir('02');
select is(pg_temp.total(pg_temp.ficha(1)), 0, 'familia com indicacao removida nao volta pela citacao');
select throws_ok($$ select pg_temp.citar(pg_temp.ficha(1)) $$, '42501', null, 'nem cita de novo');

-- ── quantas famílias seguem ─────────────────────────────────────────────────
select is(pg_temp.seguem(), 0, 'ninguem segue ainda');
insert into public.recommendation_saves(user_id, request_id) values (auth.uid(), pg_temp.pergunta());
select is(pg_temp.seguem(), 1, 'uma familia segue');
select pg_temp.agir('06');
insert into public.recommendation_saves(user_id, request_id) values (auth.uid(), pg_temp.pergunta());
select is(pg_temp.seguem(), 1, 'a familia de quem perguntou nao conta');
select is((select count(*) from public.recommendation_saves), 1::bigint, 'cada um so le a propria linha');
select pg_temp.agir('04');
insert into public.recommendation_saves(user_id, request_id) values (auth.uid(), pg_temp.pergunta());
select is(pg_temp.seguem(), 2, 'segunda familia soma');
reset role;
select pg_temp.vincular('20000000-0000-4000-8000-0000000000f2',
  '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004');
select pg_temp.agir('01');
select is(pg_temp.seguem(), 1, 'duas contas da mesma familia contam uma vez');
reset role;
insert into public.dm_blocks(blocker_user_id, blocked_user_id) values
  ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
select pg_temp.agir('01');
select is(pg_temp.seguem(), 1, 'bloquear nao muda o numero nem revela quem segue');
select pg_temp.agir('03');
select is(pg_temp.seguem(), null, 'outra cidade nao le a contagem');
reset role;
update public.recommendation_requests set is_deleted = true where id = pg_temp.pergunta();
select pg_temp.agir('02');
select is(pg_temp.seguem(), null, 'pergunta removida nao tem contagem');

select throws_ok($$ select * from public.count_question_followers(array_fill(pg_temp.pergunta(), array[101])) $$,
  '22023', null, 'mais de cem perguntas por vez e recusado');

select * from finish();
rollback;
