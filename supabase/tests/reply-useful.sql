-- "Útil" na resposta: uma marca por pessoa, só o número sai e ninguém vê quem marcou.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

\ir fixtures/foundation.inc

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
create function pg_temp.resposta(p_n integer default 1)
returns uuid language sql immutable as $$ select ('40000000-0000-4000-8000-00000000000' || p_n)::uuid $$;
create function pg_temp.marcar(p_n integer default 1)
returns void language sql as $$
  insert into public.recommendation_reply_useful(user_id, reply_id) values (auth.uid(), pg_temp.resposta(p_n))
$$;
create function pg_temp.leitura(p_n integer default 1)
returns text language sql as $$
  select total || ' ' || mine || ' ' || can_mark
  from public.list_reply_useful(pg_temp.pergunta()) where reply_id = pg_temp.resposta(p_n)
$$;

-- 01 pergunta; 02 responde duas vezes; 04 é outra família; 03 é de outra cidade.
insert into public.recommendation_requests(id, author_id, locality_id, title, body)
values (pg_temp.pergunta(), '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001', 'Quem conserta fogão?', '');
insert into public.recommendation_replies(id, request_id, author_id, body) values
  (pg_temp.resposta(1), pg_temp.pergunta(), '10000000-0000-4000-8000-000000000002', 'Primeira resposta'),
  (pg_temp.resposta(2), pg_temp.pergunta(), '10000000-0000-4000-8000-000000000002', 'Segunda resposta');

-- ── privilégios ─────────────────────────────────────────────────────────────
select ok((select relrowsecurity and relforcerowsecurity from pg_class
  where oid = 'public.recommendation_reply_useful'::regclass), 'RLS habilitada e forcada');
select is(has_table_privilege('authenticated', 'public.recommendation_reply_useful', 'UPDATE'), false,
  'marca nao se edita');
select is(has_table_privilege('service_role', 'public.recommendation_reply_useful', 'SELECT'), false,
  'nem o servidor le quem marcou');
select set_eq($$ select parameter_name::text from information_schema.parameters
  where specific_schema = 'public' and specific_name like 'list_reply_useful%' and parameter_mode = 'OUT' $$,
  $$ values ('reply_id'), ('total'), ('mine'), ('can_mark') $$, 'a leitura nao tem quem marcou');
select pg_temp.agir('anon');
select throws_ok($$ select * from public.recommendation_reply_useful $$, '42501', null, 'anonimo nao le a tabela');
select throws_ok($$ select * from public.list_reply_useful(pg_temp.pergunta()) $$, '42501', null,
  'anonimo nao le o numero');

-- ── marcar, contar e desmarcar ──────────────────────────────────────────────
select pg_temp.agir('04');
select is(pg_temp.leitura(), '0 false true', 'comeca em zero e pode marcar');
select lives_ok($$ select pg_temp.marcar() $$, 'membro da cidade marca');
select is(pg_temp.leitura(), '1 true true', 'o numero sobe e a marca e minha');
select throws_ok($$ select pg_temp.marcar() $$, '23505', null, 'uma por pessoa');
select throws_ok($$ insert into public.recommendation_reply_useful(user_id, reply_id)
  values ('10000000-0000-4000-8000-000000000001', pg_temp.resposta()) $$, '42501', null,
  'nao marca em nome de outra pessoa');
select throws_ok($$ update public.recommendation_reply_useful set reply_id = pg_temp.resposta(2) $$,
  '42501', null, 'nao move a marca');

select pg_temp.agir('02');
select is(pg_temp.leitura(), '1 false false', 'quem respondeu ve o numero e nao marca a propria');
select throws_ok($$ select pg_temp.marcar() $$, '42501', null, 'marcar a propria resposta e recusado');
select is((select count(*) from public.recommendation_reply_useful), 0::bigint, 'quem respondeu nao ve quem marcou');

select pg_temp.agir('01');
select lives_ok($$ select pg_temp.marcar() $$, 'quem perguntou marca');
select is(pg_temp.leitura(), '2 true true', 'segunda pessoa soma');
select is((select count(*) from public.recommendation_reply_useful), 1::bigint, 'cada um le so a propria marca');
delete from public.recommendation_reply_useful where reply_id = pg_temp.resposta();
select is(pg_temp.leitura(), '1 false true', 'desmarcar tira so a propria');

-- ── quem não alcança ────────────────────────────────────────────────────────
select pg_temp.agir('03');
select is(pg_temp.leitura(), null, 'outra cidade nao le o numero');
select throws_ok($$ select pg_temp.marcar() $$, '42501', null, 'outra cidade nao marca');
select throws_ok($$ select pg_temp.marcar(9) $$, '42501', null, 'resposta inexistente tem a mesma recusa');

-- ── só leitura ──────────────────────────────────────────────────────────────
reset role;
update public.locality_memberships set access = 'read_only'
where user_id = '10000000-0000-4000-8000-000000000001';
select pg_temp.agir('01');
select is(pg_temp.leitura(), '1 false false', 'vinculo so de leitura ve o numero e nao marca');
select throws_ok($$ select pg_temp.marcar() $$, '42501', null, 'vinculo so de leitura nao marca');
reset role;
update public.locality_memberships set access = 'active'
where user_id = '10000000-0000-4000-8000-000000000001';

-- ── bloqueio ────────────────────────────────────────────────────────────────
insert into public.dm_blocks(blocker_user_id, blocked_user_id) values
  ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004');
select pg_temp.agir('01');
select is(pg_temp.leitura(), '1 false false', 'quem bloqueou a autoria nao marca, e o numero nao revela quem');
select throws_ok($$ select pg_temp.marcar() $$, '42501', null, 'a recusa vale no banco');
reset role;
delete from public.dm_blocks;
insert into public.dm_blocks(blocker_user_id, blocked_user_id) values
  ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
select pg_temp.agir('01');
select is(pg_temp.leitura(), '1 false true', 'quem foi bloqueado nao descobre pelo botao');
reset role;
delete from public.dm_blocks;

-- ── suspensão e moderação ───────────────────────────────────────────────────
insert into public.profile_suspensions(user_id)
values ('10000000-0000-4000-8000-000000000001');
select pg_temp.agir('01');
select throws_ok($$ select pg_temp.marcar() $$, '42501', null, 'conta suspensa nao marca');
reset role;
delete from public.profile_suspensions;

update public.recommendation_replies set is_deleted = true where id = pg_temp.resposta(2);
select pg_temp.agir('04');
select is(pg_temp.leitura(2), null, 'resposta removida nao tem numero');
select throws_ok($$ select pg_temp.marcar(2) $$, '42501', null, 'resposta removida nao recebe marca');
reset role;
update public.recommendation_requests set is_deleted = true where id = pg_temp.pergunta();
select pg_temp.agir('04');
select is((select count(*) from public.list_reply_useful(pg_temp.pergunta())), 0::bigint,
  'pergunta removida nao tem numero');
select throws_ok($$ select pg_temp.marcar() $$, '42501', null, 'pergunta removida nao recebe marca');
reset role;
update public.recommendation_requests set is_deleted = false where id = pg_temp.pergunta();

-- ── exclusão da conta ───────────────────────────────────────────────────────
insert into public.account_deletion_requests(user_id, requested_at, due_at)
values ('10000000-0000-4000-8000-000000000004', now() - interval '20 days', now() - interval '5 days');
select pg_temp.agir('01');
select is(pg_temp.leitura(), '0 false true', 'conta em exclusao nao conta');
select pg_temp.agir('04');
select throws_ok($$ select pg_temp.marcar() $$, '42501', null, 'conta em exclusao nao marca');
reset role;
select is((select count(*) from public.recommendation_reply_useful), 1::bigint, 'a marca ainda existe');
select is(public.finalize_account_deletion('10000000-0000-4000-8000-000000000004'), 'purged', 'purga roda');
select is((select count(*) from public.recommendation_reply_useful), 0::bigint, 'a purga apaga a marca');

-- Apagar a resposta leva as marcas junto.
insert into public.recommendation_reply_useful(user_id, reply_id)
values ('10000000-0000-4000-8000-000000000001', pg_temp.resposta());
delete from public.recommendation_replies where id = pg_temp.resposta();
select is((select count(*) from public.recommendation_reply_useful), 0::bigint, 'resposta apagada leva as marcas');

select * from finish();
rollback;
