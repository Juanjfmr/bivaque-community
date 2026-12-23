-- F12: Minha Mudança guardada no servidor (`public.moving_plans`).
--
-- Cobre: RLS forçada e grants mínimos (dono, outro membro, anon), as operações
-- atômicas por passo (marcar, desmarcar, dispensar, restaurar, idempotência),
-- a troca de mês separada (formato, janela de 1 ano atrás a 2 anos à frente),
-- limites de 40 itens, corrida de dois passos em conexões diferentes, veto de
-- conta suspensa e a purga da conta conhecendo a tabela.
-- Execução somente em Supabase LOCAL: fixtures de exemplo e rollback.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select no_plan();

\ir fixtures/foundation.inc

-- Pessoas sintéticas do foundation: u1 e u2 membros; u4 para a conta suspensa;
-- u5 existe em auth.users para o limite de 40; u3 para a verificação de check.
insert into public.profile_suspensions (user_id)
values ('10000000-0000-4000-8000-000000000004');

create function pg_temp.agir_como(p_uid text)
returns void language plpgsql as $agir$
begin
  reset role;
  if p_uid = 'anon' then
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claim.role', 'anon', true);
    set local role anon;
  elsif p_uid = 'super' then
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claim.role', '', true);
  else
    perform set_config('request.jwt.claim.sub', p_uid, true);
    perform set_config('request.jwt.claim.role', 'authenticated', true);
    set local role authenticated;
  end if;
end;
$agir$;

create function pg_temp.remoto(p_conn text, p_corpo text)
returns void language plpgsql as $r$
begin
  perform extensions.dblink_exec(p_conn, 'do $corpo$ begin ' || p_corpo || '; end $corpo$');
end;
$r$;

create function pg_temp.mes(p_deslocamento integer)
returns text language sql stable as $$
  select to_char(
    (now() at time zone 'America/Sao_Paulo')::date + (p_deslocamento || ' months')::interval,
    'MM/YYYY'
  );
$$;

-- ── estrutura, RLS e privilégios ────────────────────────────────────────────
select ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.moving_plans'::regclass),
  'moving_plans tem RLS habilitada e forçada'
);
select is(
  (select count(*)::integer from pg_policies
   where schemaname = 'public' and tablename = 'moving_plans'
     and cmd in ('SELECT', 'INSERT', 'UPDATE')),
  3,
  'moving_plans tem policies de dono para ler e gravar'
);
select ok(not has_table_privilege('anon', 'public.moving_plans', 'SELECT'), 'anon não lê moving_plans');
select ok(not has_table_privilege('anon', 'public.moving_plans', 'INSERT'), 'anon não grava moving_plans');
select ok(not has_table_privilege('anon', 'public.moving_plans', 'UPDATE'), 'anon não atualiza moving_plans');
select ok(
  has_column_privilege('authenticated', 'public.moving_plans', 'month', 'SELECT'),
  'authenticated lê a coluna month'
);
select ok(
  has_column_privilege('authenticated', 'public.moving_plans', 'month', 'UPDATE'),
  'authenticated pode atualizar mês (só a própria linha, pela policy)'
);
select ok(
  not has_column_privilege('authenticated', 'public.moving_plans', 'done', 'UPDATE'),
  'os arrays done/dismissed só mudam pelas funções atômicas'
);
select ok(
  not has_column_privilege('authenticated', 'public.moving_plans', 'profile_id', 'UPDATE'),
  'authenticated não troca o profile_id da linha'
);

-- ── dono: marcar, dispensar, restaurar, idempotência ────────────────────────
select pg_temp.agir_como('10000000-0000-4000-8000-000000000001');
select lives_ok(
  $$ select public.moving_plan_set_step('g1a', 'feito') $$,
  'dono marca um passo como feito e a linha nasce'
);
select is(
  (select done from public.moving_plans),
  array['g1a'],
  'a marca ficou no array do dono'
);
select lives_ok(
  $$ select public.moving_plan_set_step('g1a', 'feito') $$,
  'repetir a mesma marca não falha'
);
select is(
  (select done from public.moving_plans),
  array['g1a'],
  'repetir é idempotente e não duplica'
);
select lives_ok(
  $$ select public.moving_plan_set_step('g1b', 'dispensado') $$,
  'dono dispensa outro passo'
);
select is(
  (select dismissed from public.moving_plans),
  array['g1b'],
  'o dispensado entrou em dismissed sem tocar no feito'
);
select lives_ok(
  $$ select public.moving_plan_set_step('g1b', 'a-fazer') $$,
  'restaurar o passo dispensado'
);
select is(
  (select dismissed from public.moving_plans),
  '{}'::text[],
  'restaurar tira o passo de dismissed'
);
select lives_ok(
  $$ select public.moving_plan_set_step('g1a', 'dispensado') $$,
  'dispensar um passo feito'
);
select is(
  (select done from public.moving_plans),
  '{}'::text[],
  'o passo dispensado sai de done'
);
select is(
  (select dismissed from public.moving_plans),
  array['g1a'],
  'e entra em dismissed'
);
select lives_ok(
  $$ select public.moving_plan_set_step('g1a', 'feito') $$,
  'marcar de novo um passo que estava dispensado'
);
select is(
  (select dismissed from public.moving_plans),
  '{}'::text[],
  'marcar como feito tira de dismissed'
);

-- ── mês: operação separada, formato e janela ────────────────────────────────
select lives_ok(
  format($$ select public.moving_plan_set_month(%L) $$, pg_temp.mes(0)),
  'dono informa o mês atual'
);
select is(
  (select month from public.moving_plans),
  pg_temp.mes(0),
  'o mês gravado é o informado'
);
select lives_ok(
  format($$ select public.moving_plan_set_month(%L) $$, pg_temp.mes(-12)),
  'mês 12 atrás ainda é aceito'
);
select lives_ok(
  format($$ select public.moving_plan_set_month(%L) $$, pg_temp.mes(24)),
  'mês 24 à frente ainda é aceito'
);
select throws_ok(
  format($$ select public.moving_plan_set_month(%L) $$, pg_temp.mes(-13)),
  '22023', null,
  'mês antes de 1 ano atrás é recusado'
);
select throws_ok(
  format($$ select public.moving_plan_set_month(%L) $$, pg_temp.mes(25)),
  '22023', null,
  'mês depois de 2 anos à frente é recusado'
);
select throws_ok(
  $$ select public.moving_plan_set_month('13/2027') $$,
  '22023', null,
  'mês fora do formato MM/AAAA é recusado'
);
select throws_ok(
  $$ select public.moving_plan_set_month('3/2027') $$,
  '22023', null,
  'mês sem zero à esquerda é recusado'
);
select lives_ok(
  $$ select public.moving_plan_set_month(null::text) $$,
  'tirar a data é aceito'
);
select is(
  (select month from public.moving_plans),
  null::text,
  'o mês fica nulo'
);
select is(
  (select done from public.moving_plans),
  array['g1a'],
  'trocar o mês não mexe nos passos'
);

-- ── validação de passo e estado ─────────────────────────────────────────────
select throws_ok(
  $$ select public.moving_plan_set_step('Maiusculo', 'feito') $$,
  '22023', null,
  'passo com maiúscula é recusado'
);
select throws_ok(
  $$ select public.moving_plan_set_step('a b', 'feito') $$,
  '22023', null,
  'passo com espaço é recusado'
);
select throws_ok(
  $$ select public.moving_plan_set_step(repeat('a', 41), 'feito') $$,
  '22023', null,
  'passo com mais de 40 caracteres é recusado'
);
select throws_ok(
  $$ select public.moving_plan_set_step('g1a', 'pronto') $$,
  '22023', null,
  'estado fora de feito/a-fazer/dispensado é recusado'
);

-- ── outro membro não lê nem grava o que não é dele ──────────────────────────
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select lives_ok(
  $$ select public.moving_plan_set_step('g1c', 'feito') $$,
  'outro membro tem o próprio plano'
);
select is(
  (select count(*)::integer from public.moving_plans),
  1,
  'cada membro só enxerga a própria linha'
);
select is(
  (select count(*)::integer from public.moving_plans where profile_id = '10000000-0000-4000-8000-000000000001'),
  0,
  'a linha do outro membro não aparece na leitura'
);
with alterada as (
  update public.moving_plans set month = '04/2027'
  where profile_id = '10000000-0000-4000-8000-000000000001'
  returning 1
)
select is(
  (select count(*)::integer from alterada),
  0,
  'o outro membro não altera o mês de ninguém pela Data API'
);
select throws_ok(
  $$ insert into public.moving_plans (profile_id, month)
     values ('10000000-0000-4000-8000-000000000001', '04/2027') $$,
  '42501', null,
  'o membro não grava profile_id de outro'
);
select throws_ok(
  $$ update public.moving_plans set done = array['g1a'] $$,
  '42501', null,
  'os arrays de passos não aceitam escrita direta'
);
select throws_ok(
  $$ update public.moving_plans set profile_id = '10000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'o membro não troca o dono da linha'
);

-- ── anon não alcança nada ───────────────────────────────────────────────────
select pg_temp.agir_como('anon');
select throws_ok(
  $$ select count(*) from public.moving_plans $$,
  '42501', null,
  'anon não lê moving_plans'
);
select throws_ok(
  $$ select public.moving_plan_set_step('g1a', 'feito') $$,
  '42501', null,
  'anon não chama a função de passo'
);
select throws_ok(
  $$ select public.moving_plan_set_month('03/2027') $$,
  '42501', null,
  'anon não chama a função de mês'
);

-- ── limite de 40 itens em cada array ────────────────────────────────────────
select pg_temp.agir_como('10000000-0000-4000-8000-000000000005');
select lives_ok(
  $x$
    do $bloco$
    begin
      for i in 1..40 loop
        perform public.moving_plan_set_step('limite-' || lpad(i::text, 2, '0'), 'feito');
      end loop;
    end
    $bloco$
  $x$,
  '40 passos feitos são aceitos'
);
select is(
  (select cardinality(done) from public.moving_plans),
  40,
  'os 40 passos ficaram gravados'
);
select throws_ok(
  $$ select public.moving_plan_set_step('limite-41', 'feito') $$,
  '54000', null,
  'o 41º passo feito é recusado pelo limite'
);
select lives_ok(
  $x$
    do $bloco$
    begin
      for i in 1..40 loop
        perform public.moving_plan_set_step('disp-' || lpad(i::text, 2, '0'), 'dispensado');
      end loop;
    end
    $bloco$
  $x$,
  '40 passos dispensados são aceitos'
);
select throws_ok(
  $$ select public.moving_plan_set_step('disp-41', 'dispensado') $$,
  '54000', null,
  'o 41º passo dispensado é recusado pelo limite'
);

-- ── check do banco: item fora do padrão e repetição ─────────────────────────
select pg_temp.agir_como('super');
select throws_ok(
  $$ insert into public.moving_plans (profile_id, done)
     values ('10000000-0000-4000-8000-000000000003', array['a', 'a']) $$,
  '23514', null,
  'a repetição no array é recusada pelo check'
);
select throws_ok(
  $$ insert into public.moving_plans (profile_id, done)
     values ('10000000-0000-4000-8000-000000000003', array['Maiusculo']) $$,
  '23514', null,
  'item fora de ^[a-z0-9-]{1,40}$ é recusado pelo check'
);
select throws_ok(
  format($$ insert into public.moving_plans (profile_id, month)
     values ('10000000-0000-4000-8000-000000000003', %L) $$, pg_temp.mes(-13)),
  '22023', null,
  'mês fora da janela é recusado também na escrita direta'
);

-- ── conta suspensa não grava ────────────────────────────────────────────────
select pg_temp.agir_como('10000000-0000-4000-8000-000000000004');
select throws_ok(
  $$ select public.moving_plan_set_step('g1a', 'feito') $$,
  '42501', null,
  'conta suspensa não grava passo'
);
select throws_ok(
  $$ select public.moving_plan_set_month('03/2027') $$,
  '42501', null,
  'conta suspensa não grava mês'
);

-- ── corrida de dois passos em conexões diferentes ───────────────────────────
-- A conexão A segura a linha (transação aberta); a B tenta marcar outro passo
-- e espera a trava em vez de sobrescrever. Depois de A confirmar, B aplica a
-- sua marca sobre o estado já gravado: as duas marcas ficam.
select pg_temp.agir_como('super');
select extensions.dblink_connect('mp_a', format(
  'host=%s port=%s dbname=%s user=postgres password=postgres',
  host(inet_server_addr()), inet_server_port(), current_database()));
select extensions.dblink_connect('mp_b', format(
  'host=%s port=%s dbname=%s user=postgres password=postgres',
  host(inet_server_addr()), inet_server_port(), current_database()));
select extensions.dblink_exec('mp_a', $$
  insert into auth.users (id, email)
  values ('e0000000-0000-4000-8000-0000000000e1', 'race-mudanca@example.invalid')
  on conflict (id) do nothing
$$);
select pg_temp.remoto('mp_a', $$
  perform set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-0000000000e1', false)
$$);
select pg_temp.remoto('mp_b', $$
  perform set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-0000000000e1', false)
$$);
select extensions.dblink_exec('mp_a', 'begin');
select pg_temp.remoto('mp_a', $$
  perform public.moving_plan_set_step('passo-um', 'feito')
$$);
select extensions.dblink_exec('mp_b', $$ set lock_timeout = '150ms' $$);
select throws_ok(
  $x$ select pg_temp.remoto('mp_b', $$ perform public.moving_plan_set_step('passo-dois', 'feito') $$) $x$,
  '55P03', null,
  'a outra aba espera a trava da linha em vez de perder a marca'
);
select extensions.dblink_exec('mp_a', 'commit');
select extensions.dblink_exec('mp_b', $$ set lock_timeout = '5s' $$);
select pg_temp.remoto('mp_b', $$
  perform public.moving_plan_set_step('passo-dois', 'feito')
$$);
select is(
  (select done from public.moving_plans
   where profile_id = 'e0000000-0000-4000-8000-0000000000e1'),
  array['passo-um', 'passo-dois'],
  'as duas marcas ficaram depois da corrida'
);
select extensions.dblink_exec('mp_a', $$
  delete from public.moving_plans where profile_id = 'e0000000-0000-4000-8000-0000000000e1'
$$);
select extensions.dblink_exec('mp_a', $$
  delete from auth.users where id = 'e0000000-0000-4000-8000-0000000000e1'
$$);
select extensions.dblink_disconnect('mp_a');
select extensions.dblink_disconnect('mp_b');

-- ── a primeira marca guarda o mês da chegada declarada ──────────────────────
select pg_temp.agir_como('super');
delete from public.moving_plans where profile_id = '10000000-0000-4000-8000-000000000002';
delete from public.member_entry_moments where user_id = '10000000-0000-4000-8000-000000000002';
insert into public.member_entry_moments (user_id, moment, arrival_date)
values (
  '10000000-0000-4000-8000-000000000002',
  'arriving',
  (now() at time zone 'America/Sao_Paulo')::date + 10
);
select pg_temp.agir_como('10000000-0000-4000-8000-000000000002');
select public.moving_plan_set_step('g1a', 'feito');
select is(
  (select month from public.moving_plans),
  to_char((now() at time zone 'America/Sao_Paulo')::date + 10, 'MM/YYYY'),
  'marcar o primeiro passo mantém o mês da chegada'
);
select public.moving_plan_set_month(null);
select public.moving_plan_set_step('g2a', 'feito');
select is(
  (select month from public.moving_plans),
  null,
  'o mês que a pessoa tirou não volta ao marcar outro passo'
);

-- ── a purga da conta conhece a tabela ───────────────────────────────────────
select pg_temp.agir_como('super');
insert into public.moving_plans (profile_id, month, done)
values ('10000000-0000-4000-8000-000000000003', '03/2027', array['g1a'])
on conflict (profile_id) do update set month = excluded.month, done = excluded.done;
insert into public.account_deletion_requests (user_id, requested_at, due_at)
values (
  '10000000-0000-4000-8000-000000000003',
  now() - interval '20 days',
  now() - interval '1 day'
)
on conflict (user_id) do update set requested_at = excluded.requested_at, due_at = excluded.due_at;
select is(
  public.finalize_account_deletion('10000000-0000-4000-8000-000000000003'),
  'purged',
  'a purga da conta conclui'
);
select is(
  (select count(*)::integer from public.moving_plans
   where profile_id = '10000000-0000-4000-8000-000000000003'),
  0,
  'a purga da conta apaga o plano de mudança'
);

select * from finish();
rollback;
