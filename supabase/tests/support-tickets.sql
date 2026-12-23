-- Chamados de ajuda (ADR-20261022, secao 3).
--
-- O que esta suite prova, contra o schema real:
--   * so quem tem conta abre, e por funcao - o cliente nao escreve na tabela;
--   * o chamado usa o e-mail da conta, e o limite de abertura por pessoa
--     recusa o sexto chamado aberto e o decimo primeiro em 24 h;
--   * cada pessoa le so os proprios chamados;
--   * so operador responde, e responder grava a resposta, muda a situacao,
--     cria o aviso no app e enfileira o e-mail no outbox;
--   * o titular le a resposta, mas NAO le quem respondeu (answered_by);
--   * apagar a conta apaga os chamados (pela purga e pelo cascade), a resposta
--     que ficou no outbox e a autoria de quem respondeu.

begin;

create extension if not exists pgtap with schema extensions;
select plan(127);

\ir fixtures/foundation.inc

-- Um operador ativo e um revogado, como em is-current-user-operator.sql.
insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-00000000000b', 'op-active@example.invalid'),
  ('10000000-0000-4000-8000-00000000000c', 'op-revoked@example.invalid');

insert into public.operators (auth_user_id, notes) values
  ('10000000-0000-4000-8000-00000000000b', 'fixture: active operator'),
  ('10000000-0000-4000-8000-00000000000c', 'fixture: revoked operator');

update public.operators
   set revoked_at = now()
 where auth_user_id = '10000000-0000-4000-8000-00000000000c';

-- â”€â”€ 1. a tabela nao e do cliente â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

select is(
  has_table_privilege('authenticated', 'public.support_tickets', 'INSERT'),
  false,
  'authenticated nao insere chamado direto na tabela'
);

select is(
  has_table_privilege('authenticated', 'public.support_tickets', 'UPDATE'),
  false,
  'authenticated nao altera chamado direto na tabela'
);

select is(
  has_table_privilege('authenticated', 'public.support_tickets', 'DELETE'),
  false,
  'authenticated nao apaga chamado direto na tabela'
);

select is(
  has_table_privilege('anon', 'public.support_tickets', 'SELECT'),
  false,
  'anonimo nao le a tabela de chamados'
);

-- O vocabulario do chamado e fechado: assunto e situacao sao enums, nao texto
-- livre. O ADR lista os cinco assuntos e as duas situacoes.
select is(
  (
    select string_agg(e.enumlabel::text, ',' order by e.enumsortorder)
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'support_ticket_topic'
  ),
  'conta,comunidade,anuncios,seguranca,outro,entrar,defeito',
  'o assunto e um entre conta, comunidade, anuncios, seguranca, outro, entrar e defeito'
);

select is(
  (
    select string_agg(e.enumlabel::text, ',' order by e.enumsortorder)
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'support_ticket_status'
  ),
  'open,answered',
  'a situacao e aberto ou respondido, e nada mais'
);

-- â”€â”€ 2. anonimo nao abre chamado â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);

select throws_ok(
  $$ select public.open_support_ticket('conta', 'Quero falar com o suporte do app.') $$,
  '42501',
  null,
  'anonimo nao abre chamado'
);

-- â”€â”€ 3. quem tem conta abre, com o e-mail da conta â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$ select public.open_support_ticket('conta', 'Nao consigo trocar a senha da minha conta.') $$,
  'membro autenticado abre chamado pela funcao'
);

select is(
  (select email from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000001'),
  'member-one@example.invalid',
  'o chamado usa o e-mail da conta, nao um e-mail digitado'
);

select is(
  (select status::text || '|' || (reply is null)::text || '|' || (answered_at is null)::text
     from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000001'),
  'open|true|true',
  'chamado novo nasce aberto, sem resposta e sem data de resposta'
);

-- 4) o texto tem tamanho minimo e maximo
select throws_ok(
  $$ select public.open_support_ticket('conta', 'curto') $$,
  '22023',
  null,
  'texto com menos de 10 caracteres e recusado'
);

select throws_ok(
  $$ select public.open_support_ticket('conta', repeat('a', 1001)) $$,
  '22023',
  null,
  'texto com mais de 1000 caracteres e recusado'
);

-- â”€â”€ 5. cada pessoa le so os proprios chamados â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

select is(
  (select count(*) from public.support_tickets),
  1::bigint,
  'quem abriu le o proprio chamado'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (select count(*) from public.support_tickets),
  0::bigint,
  'outra pessoa nao le o chamado de alguem'
);

-- 6) e nao escreve direto na tabela (nem com grant, nem com policy)
select throws_ok(
  $$ insert into public.support_tickets (user_id, email, topic, body)
     values ('10000000-0000-4000-8000-000000000002',
             'member-two@example.invalid',
             'conta',
             'insert direto na tabela de chamados') $$,
  '42501',
  null,
  'insert direto na tabela e negado'
);

select throws_ok(
  $$ update public.support_tickets set status = 'answered' $$,
  '42501',
  null,
  'update direto na tabela e negado'
);

-- â”€â”€ 7. o gate de operador vem antes de qualquer leitura â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
--
-- O id passado nao existe de proposito: quem nao e operador nao pode descobrir
-- nem se o chamado existe.

select throws_ok(
  $$ select public.answer_support_ticket(
       '99999999-0000-4000-8000-000000000001'::uuid,
       'resposta de quem nao e operador'
     ) $$,
  '42501',
  null,
  'quem nao e operador nao responde (e nao descobre se o chamado existe)'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000000c', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$ select public.answer_support_ticket(
       '99999999-0000-4000-8000-000000000001'::uuid,
       'resposta de operador revogado'
     ) $$,
  '42501',
  null,
  'operador revogado nao responde'
);

-- â”€â”€ 8. o operador responde: resposta, situacao, aviso e e-mail â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
--
-- O chamado do membro 002 entra aqui com id fixo porque a fila da operacao
-- entrega o id, nao a pergunta: e assim que o operador responde.

reset role;

insert into public.support_tickets (id, user_id, email, topic, body)
values (
  '70000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'member-two@example.invalid',
  'comunidade',
  'Quero entender como funciona a moderacao das perguntas.'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000000b', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select set_config('request.jwt.claims', '{"aal":"aal1"}', true);
select throws_ok(
  $$ select public.answer_support_ticket('70000000-0000-4000-8000-000000000001', 'resposta recusada') $$,
  '42501', null, 'operador aal1 nao responde'
);
reset role;
select is((select status::text || '|' || (reply is null)::text from public.support_tickets
  where id = '70000000-0000-4000-8000-000000000001'), 'open|true', 'aal1 nao altera chamado');
select is((select count(*) from public.outbox where type = 'support_answered') +
  (select count(*) from public.notifications where type = 'support_answered'), 0::bigint,
  'aal1 nao cria aviso nem email');
set local role authenticated;
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

select lives_ok(
  $$ select public.answer_support_ticket(
       '70000000-0000-4000-8000-000000000001'::uuid,
       'A moderacao segue as regras publicadas na Ajuda. Obrigado por perguntar.'
     ) $$,
  'operador ativo responde o chamado'
);

-- O resto da secao le como o banco inteiro: a resposta nao e do operador, e a
-- fila de envio nao tem grant para o cliente.
reset role;

select is(
  (select status::text || '|' || reply || '|' || (answered_at is not null)::text
          || '|' || (answered_by = '10000000-0000-4000-8000-00000000000b')::text
     from public.support_tickets
    where id = '70000000-0000-4000-8000-000000000001'),
  'answered|A moderacao segue as regras publicadas na Ajuda. Obrigado por perguntar.|true|true',
  'responder grava resposta, data e quem respondeu, e muda para answered'
);

select results_eq(
  $$ select type::text, action, target_type, actor_user_id
       from public.notifications
      where recipient_user_id = '10000000-0000-4000-8000-000000000002' $$,
  $$ values ('support_answered'::text, 'answered'::text, 'support_ticket'::text, null::uuid) $$,
  'a resposta cria o aviso no app para o dono, sem expor quem respondeu'
);

select results_eq(
  $$ select recipient, channel::text, type
       from public.outbox
      where type = 'support_answered' $$,
  $$ values ('member-two@example.invalid'::text, 'email'::text, 'support_answered'::text) $$,
  'a resposta poe o e-mail na fila de envio para o dono'
);

-- O e-mail leva a resposta (no protótipo a resposta chega por e-mail).
select is(
  (select payload ->> 'reply' from public.outbox where type = 'support_answered'),
  'A moderacao segue as regras publicadas na Ajuda. Obrigado por perguntar.',
  'o e-mail na fila leva o texto da resposta'
);

select is(
  (select payload ->> 'has_account' from public.outbox
    where type = 'support_answered'
      and payload ->> 'ticket_id' = '70000000-0000-4000-8000-000000000001'),
  'true',
  'o e-mail do chamado com conta leva has_account verdadeiro'
);

-- ── 8.1. o titular le a resposta, nao quem respondeu ──────────────────────
--
-- `answered_by` e dado da operacao. O grant de leitura e por coluna, sem ela:
-- um grant da tabela inteira entregaria o UUID de quem respondeu em qualquer
-- `select *` feito pelo dono do chamado.

select is(
  has_table_privilege('authenticated', 'public.support_tickets', 'SELECT'),
  false,
  'authenticated nao tem leitura da tabela inteira de chamados'
);

select is(
  has_column_privilege('authenticated', 'public.support_tickets', 'answered_by', 'SELECT'),
  false,
  'o grant de leitura nao inclui answered_by'
);

select is(
  has_column_privilege('authenticated', 'public.support_tickets', 'reply', 'SELECT'),
  true,
  'o grant de leitura inclui a resposta'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (select count(*) from public.support_tickets
    where id = '70000000-0000-4000-8000-000000000001'),
  1::bigint,
  'o titular continua lendo o proprio chamado depois da resposta'
);

select throws_ok(
  $$ select answered_by from public.support_tickets
      where id = '70000000-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'o titular nao le answered_by'
);

select throws_ok(
  $$ select * from public.support_tickets
      where id = '70000000-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'select * tambem nao entrega answered_by'
);

reset role;

-- 9) um chamado respondido nao se responde duas vezes
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000000b', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$ select public.answer_support_ticket(
       '70000000-0000-4000-8000-000000000001'::uuid,
       'segunda resposta para o mesmo chamado'
     ) $$,
  '55000',
  null,
  'chamado ja respondido e recusado'
);

-- ── 10. limite de abertura por pessoa ─────────────────────────────────────
--
-- O limite e de cinco ABERTOS. O membro 001 tem 1 aberto da secao 3; os quatro
-- abaixo fecham a cota. A versao anterior desta suite abria o sexto com um unico
-- chamado respondido no historico: passaria mesmo se respondidos ainda
-- consumissem o limite. Aqui a fronteira e exercitada dos dois lados.
reset role;

insert into public.support_tickets (id, user_id, email, topic, body)
values
  ('70000000-0000-4000-8000-000000000011',
   '10000000-0000-4000-8000-000000000001',
   'member-one@example.invalid',
   'outro',
   'chamado aberto para preencher o limite de abertos'),
  ('70000000-0000-4000-8000-000000000012',
   '10000000-0000-4000-8000-000000000001',
   'member-one@example.invalid',
   'outro',
   'chamado aberto para preencher o limite de abertos'),
  ('70000000-0000-4000-8000-000000000013',
   '10000000-0000-4000-8000-000000000001',
   'member-one@example.invalid',
   'outro',
   'chamado aberto para preencher o limite de abertos'),
  ('70000000-0000-4000-8000-000000000014',
   '10000000-0000-4000-8000-000000000001',
   'member-one@example.invalid',
   'outro',
   'chamado aberto para preencher o limite de abertos');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (select count(*) from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000001'
      and status = 'open'),
  5::bigint,
  'a pessoa chega a cinco chamados abertos'
);

select throws_ok(
  $$ select public.open_support_ticket('outro', 'Este e o sexto chamado aberto da pessoa.') $$,
  '54000',
  null,
  'o sexto chamado aberto e recusado'
);

-- Responder um dos cinco abertos devolve a vaga.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000000b', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$ select public.answer_support_ticket(
       '70000000-0000-4000-8000-000000000011'::uuid,
       'Resposta que libera uma vaga no limite de abertos.'
     ) $$,
  'o operador responde um dos cinco chamados abertos'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$ select public.open_support_ticket('comunidade', 'Quero entender como entro em um grupo.') $$,
  'chamado respondido libera a vaga de aberto'
);

select is(
  (select count(*) from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000001'
      and status = 'open'),
  5::bigint,
  'a nova abertura devolve a pessoa aos cinco abertos'
);

-- Limite de 24 h: a quarta pessoa nao tem nenhum aberto.
reset role;

select is(
  (select count(*) from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000004'
      and status = 'open'),
  0::bigint,
  'a quarta pessoa nao tem chamado aberto antes do teste de 24 h'
);

insert into public.support_tickets (
  user_id, email, topic, body, status, reply, answered_by, answered_at, created_at
)
select '10000000-0000-4000-8000-000000000004',
       'hidden-member@example.invalid',
       'conta',
       'chamado anterior desta pessoa, ja respondido',
       'answered',
       'resposta anterior',
       '10000000-0000-4000-8000-00000000000b',
       now() - interval '2 hours',
       now() - interval '2 hours'
from generate_series(1, 10);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$ select public.open_support_ticket('conta', 'Este e o decimo primeiro chamado em 24 horas.') $$,
  '54000',
  null,
  'o decimo primeiro chamado em 24 h e recusado'
);

-- A janela e de 24 h, nao um veto permanente.
reset role;

update public.support_tickets
   set created_at = now() - interval '25 hours'
 where user_id = '10000000-0000-4000-8000-000000000004';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$ select public.open_support_ticket('conta', 'Depois de 24 horas a pessoa volta a poder abrir.') $$,
  'passadas 24 h a pessoa volta a abrir chamado'
);

-- â”€â”€ 12. exclusao de conta â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$ select public.open_support_ticket('seguranca', 'Quero registrar um problema de seguranca.') $$,
  'a quinta pessoa abre um chamado antes de sair'
);

reset role;

select is(
  (select count(*) from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000005'),
  1::bigint,
  'o chamado da quinta pessoa existe antes da purga'
);

-- A resposta é enfileirada para o e-mail da conta naquele momento.
-- O id é capturado como dono do banco: o operador não lê a fila de outra pessoa
-- (a policy de select é só do titular), e na operação real o id vem da fila.
select set_config(
  'bivaque.ticket_005',
  (select id::text from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000005'),
  true
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000000b', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$ select public.answer_support_ticket(
       current_setting('bivaque.ticket_005')::uuid,
       'Resposta que nao pode sobreviver a exclusao da conta.'
     ) $$,
  'o operador responde o chamado antes da exclusao'
);

reset role;

select is(
  (select count(*) from public.outbox
    where payload ->> 'ticket_id' = current_setting('bivaque.ticket_005')),
  1::bigint,
  'a resposta esta no outbox antes da exclusao'
);

-- A pessoa troca o e-mail DEPOIS de receber a resposta. A limpeza por endereço
-- (purge_account_contact_data) procura o endereço novo; a mensagem antiga do
-- outbox só sai se a purga souber ligá-la ao chamado pelo payload.
update auth.users
   set email = 'non-member-changed@example.invalid'
 where id = '10000000-0000-4000-8000-000000000005';

select public.purge_account_contact_data(
  '10000000-0000-4000-8000-000000000005',
  'non-member-changed@example.invalid'
);

insert into public.account_deletion_requests (user_id, requested_at, due_at)
values (
  '10000000-0000-4000-8000-000000000005',
  now() - interval '16 days',
  now() - interval '1 day'
);

select is(
  public.finalize_account_deletion('10000000-0000-4000-8000-000000000005'),
  'purged',
  'a purga da conta roda depois do vencimento'
);

select is(
  (select count(*) from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000005'),
  0::bigint,
  'a purga apaga os chamados da pessoa'
);

select is(
  (select count(*) from public.outbox
    where payload ->> 'ticket_id' = current_setting('bivaque.ticket_005')),
  0::bigint,
  'a purga apaga do outbox a resposta do chamado, mesmo com o e-mail trocado'
);

select is(
  (select count(*) from public.outbox
    where payload ->> 'reply' = 'Resposta que nao pode sobreviver a exclusao da conta.'),
  0::bigint,
  'nem o texto da resposta fica no outbox'
);

-- O cascade da FK, para o caso de a conta ser apagada de vez.
insert into public.support_tickets (user_id, email, topic, body)
values ('10000000-0000-4000-8000-000000000003',
        'other-locality@example.invalid',
        'outro',
        'chamado de quem sera apagado pelo cascade');

select is(
  (select count(*) from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000003'),
  1::bigint,
  'o chamado existe antes do cascade'
);

delete from auth.users where id = '10000000-0000-4000-8000-000000000003';

select is(
  (select count(*) from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000003'),
  0::bigint,
  'apagar a conta apaga os chamados pelo cascade'
);

-- ── 13. a exclusao do operador preserva a resposta e apaga a autoria ──────
--
-- A exclusao real e soft delete, logo o ON DELETE SET NULL da FK de
-- answered_by nao dispara. Sem o UPDATE na purga, o UUID de quem respondeu
-- ficaria no chamado de outra pessoa para sempre.

insert into public.account_deletion_requests (user_id, requested_at, due_at)
values (
  '10000000-0000-4000-8000-00000000000b',
  now() - interval '16 days',
  now() - interval '1 day'
);

select is(
  public.finalize_account_deletion('10000000-0000-4000-8000-00000000000b'),
  'purged',
  'a purga da conta do operador roda'
);

select is(
  (select (answered_by is null)::text || '|' || (reply is not null)::text
     from public.support_tickets
    where id = '70000000-0000-4000-8000-000000000001'),
  'true|true',
  'a purga apaga a autoria (answered_by) e preserva a resposta'
);

-- ── 14. chamado sem conta, contato e idempotencia ───────────────────────────
--
-- A tabela continua sem escrita do cliente; o novo caminho de abertura sem
-- conta e uma funcao separada, so de service_role. Um operador novo atende os
-- chamados desta parte (o operador 00b foi revogado pela purga da secao 13).

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000006', null),
  ('10000000-0000-4000-8000-00000000000d', 'op-support@example.invalid');

insert into public.operators (auth_user_id, notes) values
  ('10000000-0000-4000-8000-00000000000d', 'fixture: active operator for support');

select is(
  has_column_privilege('authenticated', 'public.support_tickets', 'contact', 'SELECT'),
  false,
  'authenticated nao tem leitura da coluna contact'
);

select is(
  has_column_privilege('authenticated', 'public.support_tickets', 'request_key', 'SELECT'),
  false,
  'authenticated nao tem leitura da coluna request_key'
);

set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'Anonimo tentando abrir chamado sem conta.', 'guest-anon@example.invalid',
       '71000000-0000-4000-8000-000000000000'::uuid) $$,
  '42501',
  null,
  'anonimo nao executa a abertura sem conta'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'Membro tentando abrir chamado sem conta.', 'guest-member@example.invalid',
       '71000000-0000-4000-8000-000000000000'::uuid) $$,
  '42501',
  null,
  'membro comum nao executa a abertura sem conta'
);

reset role;
set local role service_role;
select set_config('request.jwt.claim.sub', '', true);

select lives_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'Nao consigo entrar na minha conta nova.',
       'Guest.One@Example.invalid',
       '71000000-0000-4000-8000-000000000001'::uuid) $$,
  'service_role abre chamado sem conta com contato de e-mail'
);

reset role;

select is(
  (select (user_id is null)::text || '|' || (email is null)::text || '|' || contact
     from public.support_tickets
    where request_key = '71000000-0000-4000-8000-000000000001'),
  'true|true|Guest.One@Example.invalid',
  'o chamado sem conta nasce sem user_id e sem email, com o contato informado'
);

select set_config(
  'bivaque.guest_email_ticket',
  (select id::text from public.support_tickets
    where request_key = '71000000-0000-4000-8000-000000000001'),
  true
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select is(
  (select count(*) from public.support_tickets
    where id = current_setting('bivaque.guest_email_ticket')::uuid),
  0::bigint,
  'membro autenticado nao le chamado sem conta'
);
select throws_ok(
  $$ select contact from public.support_tickets
      where id = current_setting('bivaque.guest_email_ticket')::uuid $$,
  '42501',
  null,
  'authenticated nao le a coluna contact'
);
reset role;

set local role service_role;
select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'Contato invalido nao pode abrir chamado.', '123',
       '71000000-0000-4000-8000-000000000002'::uuid) $$,
  '22023',
  null,
  'contato sem formato de e-mail nem telefone com DDD e recusado'
);

-- Contato invalido, CPF e e-mail com parte local acentuada sao recusados aqui tambem.
select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'Contato com CPF como telefone nao pode abrir chamado.',
       '529' || '982' || '247' || '25',
       '71000000-0000-4000-8000-000000000010'::uuid) $$,
  '22023',
  null,
  'CPF com 11 digitos seguidos e recusado como contato no banco'
);

select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'Contato com CPF formatado nao pode abrir chamado.',
       '529' || '.' || '982' || '.' || '247' || '-' || '25',
       '71000000-0000-4000-8000-000000000011'::uuid) $$,
  '22023',
  null,
  'CPF com ponto e traco e recusado como contato no banco'
);

select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'Contato com CPF dentro do e-mail nao pode abrir chamado.',
       '529' || '982' || '247' || '25' || '@example.invalid',
       '71000000-0000-4000-8000-000000000012'::uuid) $$,
  '22023',
  null,
  'CPF dentro do e-mail e recusado como contato no banco'
);

select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'E-mail com parte local acentuada nao pode abrir chamado.',
       'josé@example.invalid',
       '71000000-0000-4000-8000-000000000013'::uuid) $$,
  '22023',
  null,
  'e-mail com parte local acentuada e recusado no banco'
);

select lives_ok(
  $$ select public.open_anonymous_support_ticket(
       'defeito', 'Telefone com DDD entre parenteses continua aceito.',
       '(52) 99822-4725',
       '71000000-0000-4000-8000-000000000014'::uuid) $$,
  'telefone com parenteses e traco parecido com CPF continua aceito no banco'
);

select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'curto', 'guest-short@example.invalid',
       '71000000-0000-4000-8000-000000000003'::uuid) $$,
  '22023',
  null,
  'texto curto do chamado sem conta e recusado'
);

-- A mesma chave com o mesmo contato (normalizado) devolve a mesma linha.
select lives_ok(
  $$ select public.open_anonymous_support_ticket(
       'entrar', 'Outro texto que nao pode duplicar o chamado.',
       '  guest.one@example.invalid ', '71000000-0000-4000-8000-000000000001'::uuid) $$,
  'repetir a chave com o mesmo contato e aceito'
);
reset role;

select is(
  (select count(*) from public.support_tickets
    where request_key = '71000000-0000-4000-8000-000000000001'),
  1::bigint,
  'a chave repetida do mesmo contato nao cria segundo chamado'
);

select is(
  (select id::text from public.support_tickets
    where request_key = '71000000-0000-4000-8000-000000000001'),
  current_setting('bivaque.guest_email_ticket'),
  'a chave repetida devolve a mesma linha'
);

-- Outro contato com a mesma chave nao enxerga a linha do primeiro.
set local role service_role;
select lives_ok(
  $$ select public.open_anonymous_support_ticket(
       'defeito', 'Outro contato usando a mesma chave de envio.',
       'guest.two@example.invalid', '71000000-0000-4000-8000-000000000001'::uuid) $$,
  'outro contato com a mesma chave abre o proprio chamado'
);
reset role;

select is(
  (select count(*) from public.support_tickets
    where request_key = '71000000-0000-4000-8000-000000000001'),
  2::bigint,
  'a mesma chave para outro contato nao devolve a linha alheia'
);

-- Teto de abertos por contato: 3.
set local role service_role;
select lives_ok(
  $$ select public.open_anonymous_support_ticket('defeito', 'Primeiro chamado aberto do limite.', 'guest.limit@example.invalid', '71111111-0000-4000-8000-000000000001'::uuid),
            public.open_anonymous_support_ticket('defeito', 'Segundo chamado aberto do limite.', 'guest.limit@example.invalid', '71111111-0000-4000-8000-000000000002'::uuid),
            public.open_anonymous_support_ticket('defeito', 'Terceiro chamado aberto do limite.', 'guest.limit@example.invalid', '71111111-0000-4000-8000-000000000003'::uuid) $$,
  'o mesmo contato chega a tres chamados abertos'
);

select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'defeito', 'Quarto chamado aberto do mesmo contato.', 'guest.limit@example.invalid',
       '71111111-0000-4000-8000-000000000004'::uuid) $$,
  '54000',
  null,
  'o quarto chamado aberto do mesmo contato e recusado'
);
reset role;

-- Teto de 24 h: 5 por contato, mesmo respondidos.
insert into public.support_tickets (
  user_id, email, contact, topic, body, status, reply, answered_by, answered_at, created_at
)
select null, null, 'guest.day@example.invalid', 'outro',
       'chamado respondido para preencher o teto diario', 'answered',
       'resposta do teto diario',
       '10000000-0000-4000-8000-00000000000d',
       now() - interval '1 hour', now() - interval '1 hour'
from generate_series(1, 5);

set local role service_role;
select throws_ok(
  $$ select public.open_anonymous_support_ticket(
       'outro', 'Sexto chamado do contato em 24 horas.', 'guest.day@example.invalid',
       '71111111-0000-4000-8000-000000000005'::uuid) $$,
  '54000',
  null,
  'o sexto chamado do mesmo contato em 24 h e recusado'
);
reset role;

update public.support_tickets
   set created_at = now() - interval '25 hours'
 where contact = 'guest.day@example.invalid';

set local role service_role;
select lives_ok(
  $$ select public.open_anonymous_support_ticket(
       'outro', 'Passadas 24 horas o contato volta a abrir.', 'guest.day@example.invalid',
       '71111111-0000-4000-8000-000000000006'::uuid) $$,
  'passadas 24 h o contato volta a abrir chamado'
);
reset role;

-- Conta sem e-mail continua abrindo e recebendo aviso no app.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000006', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$ select public.open_support_ticket(
       'conta', 'Conta sem e-mail ainda pede ajuda pelo app.') $$,
  'conta sem e-mail abre chamado'
);
reset role;

select is(
  (select (email is null)::text from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000006'),
  'true',
  'o chamado da conta sem e-mail fica com email nulo'
);

select set_config(
  'bivaque.ticket_no_email',
  (select id::text from public.support_tickets
    where user_id = '10000000-0000-4000-8000-000000000006'),
  true
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000000d', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

select lives_ok(
  $$ select public.answer_support_ticket(
       current_setting('bivaque.ticket_no_email')::uuid,
       'Resposta para a conta sem e-mail chega no app.'
     ) $$,
  'operador responde chamado de conta sem e-mail'
);
reset role;

select is(
  (select count(*) from public.notifications
    where recipient_user_id = '10000000-0000-4000-8000-000000000006'
      and type = 'support_answered'
      and target_id = current_setting('bivaque.ticket_no_email')::uuid),
  1::bigint,
  'a conta sem e-mail recebe o aviso no app'
);

select is(
  (select count(*) from public.outbox
    where type = 'support_answered'
      and payload ->> 'ticket_id' = current_setting('bivaque.ticket_no_email')),
  0::bigint,
  'a conta sem e-mail nao gera linha de e-mail na fila'
);

-- Idempotencia com conta: mesma pessoa, mesma chave; outra pessoa, chave igual.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

select lives_ok(
  $$ select public.open_support_ticket(
       'conta', 'Chamado com chave repetida para provar idempotencia.',
       '74000000-0000-4000-8000-000000000001'::uuid) $$,
  'conta abre chamado com chave de envio'
);
reset role;

select set_config(
  'bivaque.ticket_chave',
  (select id::text from public.support_tickets
    where request_key = '74000000-0000-4000-8000-000000000001'),
  true
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

select lives_ok(
  $$ select public.open_support_ticket(
       'conta', 'Repeticao da mesma chave pelo mesmo dono.',
       '74000000-0000-4000-8000-000000000001'::uuid) $$,
  'a mesma chave pela mesma conta e aceita'
);
reset role;

select is(
  (select count(*) from public.support_tickets
    where request_key = '74000000-0000-4000-8000-000000000001'),
  1::bigint,
  'a chave repetida da conta devolve a mesma linha'
);

select is(
  (select id::text from public.support_tickets
    where request_key = '74000000-0000-4000-8000-000000000001'),
  current_setting('bivaque.ticket_chave'),
  'a chave repetida da conta devolve o mesmo id'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

select lives_ok(
  $$ select public.open_support_ticket(
       'conta', 'Outra conta com a mesma chave nao pode ver a linha alheia.',
       '74000000-0000-4000-8000-000000000001'::uuid) $$,
  'outra conta com a mesma chave abre o proprio chamado'
);
reset role;

select is(
  (select count(*) from public.support_tickets
    where request_key = '74000000-0000-4000-8000-000000000001'),
  2::bigint,
  'a chave igual em outra conta nao devolve a linha do primeiro dono'
);

-- A chave repetida DEPOIS de respondida devolve so o uuid, sem answered_by.
set local role service_role;
select lives_ok(
  $$ select public.operator_answer_support_ticket(
       '10000000-0000-4000-8000-00000000000d'::uuid,
       current_setting('bivaque.ticket_chave')::uuid,
       'Resposta antes de repetir a chave depois de respondido.'
     ) $$,
  'o operador responde o chamado da chave antes da repeticao'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

select is(
  public.open_support_ticket(
    'conta', 'Repeticao da chave depois de o chamado ser respondido.',
    '74000000-0000-4000-8000-000000000001'::uuid
  )::text,
  current_setting('bivaque.ticket_chave'),
  'repetir a chave depois da resposta devolve o mesmo id'
);

select is(
  pg_typeof(public.open_support_ticket(
    'conta', 'Repeticao da chave depois de o chamado ser respondido.',
    '74000000-0000-4000-8000-000000000001'::uuid
  ))::text,
  'uuid',
  'as duas aberturas devolvem so o uuid do chamado, nunca a linha com answered_by'
);
reset role;

select is(
  (select count(*) from public.support_tickets
    where request_key = '74000000-0000-4000-8000-000000000001'),
  2::bigint,
  'repetir a chave depois da resposta nao cria chamado novo'
);

-- ── 15. resposta do chamado sem conta: e-mail na fila, telefone so grava ───

set local role service_role;
select lives_ok(
  $$ select public.open_anonymous_support_ticket(
       'defeito', 'Meu telefone para retorno sobre o defeito no app.',
       '(11) 91234-5678', '72000000-0000-4000-8000-000000000001'::uuid) $$,
  'service_role abre chamado sem conta com telefone com DDD'
);
reset role;

select set_config(
  'bivaque.guest_phone_ticket',
  (select id::text from public.support_tickets
    where request_key = '72000000-0000-4000-8000-000000000001'),
  true
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000000d', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

select lives_ok(
  $$ select public.answer_support_ticket(
       current_setting('bivaque.guest_email_ticket')::uuid,
       'Resposta ao chamado sem conta por e-mail.'
     ) $$,
  'operador responde chamado sem conta com contato de e-mail'
);

select lives_ok(
  $$ select public.answer_support_ticket(
       current_setting('bivaque.guest_phone_ticket')::uuid,
       'Resposta ao chamado sem conta por telefone.'
     ) $$,
  'operador responde chamado sem conta com contato de telefone'
);
reset role;

select is(
  (select count(*) from public.outbox
    where type = 'support_answered'
      and payload ->> 'ticket_id' = current_setting('bivaque.guest_email_ticket')
      and recipient = 'guest.one@example.invalid'),
  1::bigint,
  'chamado sem conta com e-mail poe a resposta na fila para esse endereco'
);

select is(
  (select payload ->> 'has_account' from public.outbox
    where type = 'support_answered'
      and payload ->> 'ticket_id' = current_setting('bivaque.guest_email_ticket')),
  'false',
  'o e-mail do chamado sem conta leva has_account falso'
);

select is(
  (select count(*) from public.notifications
    where type = 'support_answered'
      and target_id = current_setting('bivaque.guest_email_ticket')::uuid),
  0::bigint,
  'chamado sem conta nao tenta aviso no app sem destinatario'
);

select is(
  (select count(*) from public.outbox
    where type = 'support_answered'
      and payload ->> 'ticket_id' = current_setting('bivaque.guest_phone_ticket')),
  0::bigint,
  'chamado sem conta com telefone nao gera linha de e-mail'
);

select is(
  (select (status::text in ('answered'))::text || '|' || (reply is not null)::text
     from public.support_tickets
    where id = current_setting('bivaque.guest_phone_ticket')::uuid),
  'true|true',
  'chamado sem conta com telefone fica respondido com a resposta gravada'
);

select is(
  (select count(*) from public.operator_actions
    where target_type = 'support_ticket'
      and target_id = current_setting('bivaque.guest_phone_ticket')::uuid
      and action = 'support_ticket_answered'
      and actor_id = '10000000-0000-4000-8000-00000000000d'),
  1::bigint,
  'a resposta registra a acao na auditoria da operacao'
);

-- ── 16. leitura do painel: so operador, abertos primeiro, sem dado pessoal ─

select is(
  has_function_privilege(
    'authenticated',
    'public.operator_list_support_tickets(uuid, public.support_ticket_status, timestamptz, uuid, integer)',
    'EXECUTE'
  ),
  false,
  'membro comum nao executa a leitura da fila do painel'
);

set local role service_role;
select throws_ok(
  $$ select * from public.operator_list_support_tickets(
       '10000000-0000-4000-8000-000000000001'::uuid, null, null, null, 50) $$,
  '42501',
  null,
  'a leitura do painel recusa quem nao e operador'
);
reset role;

with linhas as (
  select row_number() over () as n, status, created_at, id
  from public.operator_list_support_tickets(
    '10000000-0000-4000-8000-00000000000d'::uuid, null, null, null, 50
  )
)
select is(
  (select count(*)
     from linhas a
     join linhas b on b.n = a.n + 1
    where (a.status = 'answered' and b.status = 'open')
       or (a.status = b.status and (b.created_at, b.id) < (a.created_at, a.id))),
  0::bigint,
  'a fila traz abertos primeiro e, dentro do estado, mais antigos antes'
);

select is(
  (select status::text from public.operator_list_support_tickets(
     '10000000-0000-4000-8000-00000000000d'::uuid, null, null, null, 50
   ) limit 1),
  'open',
  'a primeira linha da fila e um chamado aberto enquanto houver aberto'
);

select is(
  (select contact from public.operator_read_support_ticket(
     '10000000-0000-4000-8000-00000000000d'::uuid,
     current_setting('bivaque.ticket_no_email')::uuid
   )),
  null,
  'a leitura do painel nao expoe contato de chamado de conta'
);

select is(
  (select contact from public.operator_read_support_ticket(
     '10000000-0000-4000-8000-00000000000d'::uuid,
     current_setting('bivaque.guest_phone_ticket')::uuid
   )),
  '(11) 91234-5678',
  'a leitura do painel mostra o contato do chamado sem conta'
);

select set_config(
  'bivaque.cursor_id',
  (select id::text from public.operator_list_support_tickets(
     '10000000-0000-4000-8000-00000000000d'::uuid, null, null, null, 2
   ) offset 1 limit 1),
  true
);

select is(
  (select count(*) from public.operator_list_support_tickets(
     '10000000-0000-4000-8000-00000000000d'::uuid,
     null, null, null, 2
   )
   where id = current_setting('bivaque.cursor_id')::uuid),
  1::bigint,
  'o cursor ainda aparece na primeira pagina de tamanho 2'
);

select is(
  (select count(*) from (
     -- A funcao devolve uma linha a mais para dizer se ha proxima pagina.
     select id from public.operator_list_support_tickets(
       '10000000-0000-4000-8000-00000000000d'::uuid, null, null, null, 2
     ) limit 2
   ) as primeira
   join public.operator_list_support_tickets(
     '10000000-0000-4000-8000-00000000000d'::uuid,
     (select status from public.operator_list_support_tickets(
        '10000000-0000-4000-8000-00000000000d'::uuid, null, null, null, 2
      ) offset 1 limit 1),
     (select created_at from public.operator_list_support_tickets(
        '10000000-0000-4000-8000-00000000000d'::uuid, null, null, null, 2
      ) offset 1 limit 1),
     current_setting('bivaque.cursor_id')::uuid,
     2
   ) as seguinte on seguinte.id = primeira.id),
  0::bigint,
  'a pagina seguinte com o cursor nao repete a anterior'
);

set local role service_role;
select throws_ok(
  $$ select * from public.operator_list_support_tickets(
       '10000000-0000-4000-8000-00000000000d'::uuid,
       'open'::public.support_ticket_status, null, null, 2) $$,
  '22023',
  null,
  'cursor incompleto e recusado'
);
reset role;

-- ── 17. retencao: respondido ha 90 dias e aberto ha 180 dias ────────────────

insert into public.support_tickets (
  id, user_id, email, contact, topic, body, status, reply, answered_by, answered_at, created_at
) values
  ('73000000-0000-4000-8000-000000000001', null, null, 'old-guest@example.invalid',
   'outro', 'Texto antigo do chamado sem conta que precisa sair.',
   'answered', 'Resposta antiga', '10000000-0000-4000-8000-00000000000d',
   now() - interval '91 days', now() - interval '92 days'),
  ('73000000-0000-4000-8000-000000000002', null, null, 'recent-guest@example.invalid',
   'outro', 'Texto recente do chamado sem conta que ainda fica.',
   'answered', 'Resposta recente', '10000000-0000-4000-8000-00000000000d',
   now() - interval '89 days', now() - interval '90 days'),
  ('73000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
   'member-one@example.invalid', null, 'outro',
   'Texto de chamado de conta respondido ha 91 dias.',
   'answered', 'Resposta de conta', '10000000-0000-4000-8000-00000000000d',
   now() - interval '91 days', now() - interval '92 days');

insert into public.support_tickets (
  id, user_id, email, contact, topic, body, created_at
) values
  ('73000000-0000-4000-8000-000000000004', null, null, 'old-open@example.invalid',
   'outro', 'Texto aberto antigo do chamado sem conta que precisa sair.',
   now() - interval '181 days'),
  ('73000000-0000-4000-8000-000000000005', null, null, 'recent-open@example.invalid',
   'outro', 'Texto aberto recente do chamado sem conta que ainda fica.',
   now() - interval '179 days');

insert into public.outbox (recipient, channel, type, payload)
values (
  'old-guest@example.invalid', 'email', 'support_answered',
  jsonb_build_object('ticket_id', '73000000-0000-4000-8000-000000000001', 'reply', 'Resposta antiga')
);

select is(
  private.purge_answered_guest_support_tickets(),
  2::bigint,
  'a rotina diaria apaga o respondido ha 90 dias e o aberto ha 180 dias'
);

select is(
  (select (
     contact is null
     and body is null
     and reply = 'Resposta apagada pelo prazo de guarda.'
     and status = 'answered'
   )::text from public.support_tickets
    where id = '73000000-0000-4000-8000-000000000001'),
  'true',
  'o chamado sem conta antigo perde contato, texto e teor da resposta'
);

select is(
  (select (contact is not null and body is not null and reply = 'Resposta recente')::text
     from public.support_tickets
    where id = '73000000-0000-4000-8000-000000000002'),
  'true',
  'o chamado sem conta respondido ha menos de 90 dias fica intacto'
);

select is(
  (select (contact is null and body is not null)::text from public.support_tickets
    where id = '73000000-0000-4000-8000-000000000003'),
  'true',
  'a retencao do visitante nao apaga chamado de conta'
);

select is(
  (select (
     contact is null
     and body is null
     and status = 'open'
     and reply is null
     and answered_at is null
   )::text from public.support_tickets
    where id = '73000000-0000-4000-8000-000000000004'),
  'true',
  'o chamado sem conta aberto ha 180 dias perde contato e texto sem virar respondido'
);

select is(
  (select (contact is not null and body is not null and status = 'open')::text
     from public.support_tickets
    where id = '73000000-0000-4000-8000-000000000005'),
  'true',
  'o chamado sem conta aberto ha menos de 180 dias fica intacto'
);

select is(
  (select count(*) from public.outbox
    where payload ->> 'ticket_id' = '73000000-0000-4000-8000-000000000001'),
  0::bigint,
  'a fila de envio do chamado sem conta antigo tambem sai'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-00000000000d', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
select throws_ok(
  $$ select public.answer_support_ticket(
       '73000000-0000-4000-8000-000000000004'::uuid,
       'tentativa de responder chamado que perdeu os dados'
     ) $$,
  'P0005',
  null,
  'o banco recusa responder chamado aberto que perdeu os dados na retencao'
);
reset role;

-- ── 18. limitador do visitante: RLS forcada, IP antes do contato e teto global ─

select is(
  (select (c.relrowsecurity and c.relforcerowsecurity)::text
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private'
      and c.relname = 'support_guest_limits'),
  'true',
  'a tabela do limitador tem RLS habilitada e forcada'
);

set local role service_role;
select is(
  public.support_guest_attempt(
    p_ip_hash => repeat('1', 64),
    p_contact_hash => repeat('2', 64),
    p_ip_max => 1,
    p_contact_max => 5,
    p_window_seconds => 600,
    p_global_hash => repeat('3', 64),
    p_global_max => 200,
    p_global_window_seconds => 3600
  ),
  true,
  'a primeira tentativa do IP dentro do limite passa'
);
select is(
  public.support_guest_attempt(
    p_ip_hash => repeat('1', 64),
    p_contact_hash => repeat('2', 64),
    p_ip_max => 1,
    p_contact_max => 5,
    p_window_seconds => 600,
    p_global_hash => repeat('3', 64),
    p_global_max => 200,
    p_global_window_seconds => 3600
  ),
  false,
  'o segundo IP acima do teto e recusado'
);
reset role;

select is(
  (select hits from private.support_guest_limits
    where scope = 'contact' and key_hash = repeat('2', 64)),
  1,
  'IP barrado nao gasta a cota de contato'
);

set local role service_role;
select is(
  public.support_guest_attempt(
    p_ip_hash => repeat('4', 64),
    p_contact_hash => repeat('5', 64),
    p_ip_max => 10,
    p_contact_max => 10,
    p_window_seconds => 600,
    p_global_hash => repeat('6', 64),
    p_global_max => 1,
    p_global_window_seconds => 3600
  ),
  true,
  'a primeira tentativa dentro do teto global passa'
);
select is(
  public.support_guest_attempt(
    p_ip_hash => repeat('4', 64),
    p_contact_hash => repeat('5', 64),
    p_ip_max => 10,
    p_contact_max => 10,
    p_window_seconds => 600,
    p_global_hash => repeat('6', 64),
    p_global_max => 1,
    p_global_window_seconds => 3600
  ),
  false,
  'a segunda tentativa e recusada pelo teto global por hora'
);
reset role;

select is(
  (select hits from private.support_guest_limits
    where scope = 'global' and key_hash = repeat('6', 64)),
  2,
  'o teto global conta as duas chamadas'
);

select is(
  (select hits from private.support_guest_limits
    where scope = 'contact' and key_hash = repeat('5', 64)),
  1,
  'o teto global barra antes de contar o contato'
);

select * from finish();

rollback;
