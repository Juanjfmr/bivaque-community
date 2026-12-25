# Bivaque Community — Pilot Runbook

Versão alvo: lançamento nacional, organizado por cidade, sem cobrança. Manaus é uma cidade de exemplo.
Admissão por verificação, com exceção documental autorizada.

Este documento descreve os procedimentos operacionais, de privacidade e de
incidente para o operador humano que conduz o piloto fechado do Bivaque
Community. Nao substitui julgamento profissional nem constitui declaracao de
conformidade legal.

Todos os comandos citados sao executaveis na raiz deste repositorio com
`npx pnpm@11.18.0 <script>`. Os lugares de console listados referem-se ao
dashboard do Supabase (`https://supabase.com/dashboard`) e ao console de
execucao Next.js em producao.

---

## 1. Pre-requisitos do operador

- Acesso ao dashboard do Supabase do projeto de producao (projeto separado de
  dev e teste).
- Acesso ao servidor onde a aplicacao Next.js esta implantada.
- Acesso de leitura a este repositorio. O `.env` de producao so e acessado
  em excecao de incidente — o check diario do Portal usa o probe
  `/api/admin/portal-health`, nao a chave local.
- Pelo menos duas contas de teste com perfis em Manaus (uma verificada como
  `active_federal_military`, uma como `rejected`).
- Ambiente local com Node >= 22, Docker rodando (para a stack local do
  Supabase) e `npx pnpm@11.18.0` funcional.

**Variaveis de ambiente do operador (nunca commitadas):**

| Variavel | Uso | Exposicao |
|---|---|---|
| `SUPABASE_URL` | URL do projeto Supabase de producao | Servidor |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de service role (privilegios elevados) | Servidor — nunca cliente |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do Supabase exposta ao navegador | Cliente |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave anonima exposta ao navegador | Cliente |
| `PORTAL_DADOS_API_KEY` | Chave da API do Portal da Transparencia | Servidor — nunca cliente |
| `RLS_PROBE_EMAIL` | E-mail da conta de teste do probe de RLS (usuário comum) | Servidor |
| `RLS_PROBE_PASSWORD` | Senha da conta de teste do probe de RLS | Servidor — nunca cliente |

O arquivo `.env` e gitignorado. O arquivo `.env.example` contem apenas
placeholders (`<...>`) e e seguro commit. A chave do Portal vive no header
HTTP `chave-api-dados` enviado pelo servidor Next.js — nunca aparece no
trafego do navegador.

---

## 2. Portal token stewardship (chave-api-dados)

A chave da API do Portal da Transparencia (`PORTAL_DADOS_API_KEY`) e o segredo
operacional mais sensivel do piloto. Compromete-la expoe todos os CPFs
verificados ao operador de uma chave valida do Portal.

### Checklist diario de stewardship

- [ ] Confirmar que `PORTAL_DADOS_API_KEY` esta presente no `.env` de producao
      e que o valor nao aparece em nenhum log, commit ou ticket.
- [ ] Verificar no dashboard do Supabase se a service role key nao foi exposta
      (Logs → Edge Functions / API logs — buscar por `chave-api-dados` ou
      `service_role` em payloads de resposta).
- [ ] Executar localmente: `npx pnpm@11.18.0 test:secrets` — confirmar que o
      scanner nao encontra secrets nos tracked files.

### Rodizio de chave

Se houver suspeita de comprometimento:

1. Solicitar nova chave no portal `https://api.portaldatransparencia.gov.br`.
2. Atualizar `PORTAL_DADOS_API_KEY` no `.env` de producao.
3. Reiniciar o servidor Next.js para recarregar a variavel.
4. Revogar a chave antiga no portal.
5. Registrar data, motivo e novo identificador da chave (nunca o valor).

### Verificacao apos atualizacao

Nao teste a chave localmente contra o Portal com credenciais de producao.
Apos atualizar `PORTAL_DADOS_API_KEY` no `.env` de producao e reiniciar o
servidor, autentique-se como operador e abra `/api/admin/portal-health`.
O probe chama o Portal com a chave do servidor e devolve `status: "ok"`
(estados como `invalid_key` e `timeout`; consulte a secao 4 para diagnosticar). A chave nunca sai do servidor.


---

## 3. Admissao — cadastro aberto com verificacao

O cadastro e aberto: qualquer pessoa cria conta (codigo enviado por e-mail no deploy de producao informado, `e0c9a06fd`) e
segue para a verificacao de elegibilidade. O acesso so se completa apos a
verificacao no Portal da Transparencia. O operador nao emite convites: monitora
a fila de verificacao e age quando ela falha ou estagna.

### Checklist de monitoramento da admissao

- [ ] Confirmar que o novo usuario entrou pelo fluxo de onboarding (codigo enviado por e-mail no deploy de producao informado) e criou conta.
- [ ] Verificar que o email do usuario nao esta associado a uma conta
      existente (Supabase Dashboard → Authentication → Users → buscar email).
- [ ] Confirmar que o usuario pertence ao publico elegivel: militar federal
      ativo, veterano (`reformado`) ou pensionista militar federal, com cidade escolhida
      no cadastro; Manaus não é limite de acesso.
- [ ] Monitorar a verificacao pendente: quando o Portal nao responde ou a
      verificacao estagna, o operador diagnostica (secao 4) e reemite a
      verificacao se a causa for `TIMEOUT` ou `INVALID_KEY`.
- [ ] Registrar: data da admissao, email (hash), localidade (manaus-am).

### Comando de verificacao de admissao pendente

```sh
# Listar usuarios criados nos ultimos 7 dias (console SQL do Supabase):
select id, email, created_at, raw_app_meta_data
from auth.users
where created_at > now() - interval '7 days'
order by created_at desc;
```

### Nao fazer

- Não conceder acesso sem verificação ou decisão documental no fluxo autorizado.
- Não alterar payload ou resultado do Portal por console; a exceção usa o painel de documentos.
- Nao criar contas em lote sem rastreabilidade individual.

---

## 4. Verification failure response

Quando a verificacao do Portal da Transparencia falha, o usuario recebe uma
mensagem generica de rejeicao. O operador precisa diagnosticar a causa.

### Diagnosticos possiveis

| Codigo de erro | Causa | Acao do operador |
|---|---|---|
| `INVALID_KEY` | `PORTAL_DADOS_API_KEY` ausente ou invalida | Verificar `.env` de producao; seguir secao 2 (rodizio de chave) |
| `TIMEOUT` | Portal nao respondeu em 10s | Verificar status do Portal em `https://api.portaldatransparencia.gov.br`; reemitir verificacao |
| `RATE_LIMITED` (429) | Limite de requisicoes do Portal atingido | Esperar janela de rate limit; nao reemitir em loop |
| `HTTP_ERROR` | Erro HTTP inesperado do Portal | Verificar logs do servidor Next.js; inspecionar codigo HTTP |
| `SCHEMA_DRIFT` | Resposta do Portal mudou de formato | Abrir investigacao; nao alterar o classificador sem testes |
| Rejeicao por elegibilidade | CPF nao pertence ao publico-alvo | Resposta esperada — o usuario nao e elegivel |

### Checklist de resposta a falha de verificacao

- [ ] Confirmar nos logs do servidor qual codigo de erro foi emitido.
- [ ] Se `INVALID_KEY` ou `TIMEOUT`: corrigir a causa raiz.
- [ ] Se rejeicao por elegibilidade: nenhuma acao — resposta correta.
- [ ] Registrar: CPF (hash), codigo de erro, timestamp, acao tomada.
- [ ] NUNCA informar ao usuario o motivo exato da rejeicao (dado sensivel de
      elegibilidade).

---

## 5. Family-invite revocation

Contas familiares vinculadas (`family_account_links` no schema `private`)
podem precisar de revogacao. A revogacao remove o vinculo, mas nao exclui a
conta Auth do familiar.

### Checklist de revogacao

- [ ] Confirmar a identidade do titular e do familiar vinculado.
- [ ] No console SQL do Supabase (schema `private`):
      ```sql
      -- Identificar o vinculo
      select * from private.family_account_links
      where holder_user_id = '<uuid-do-titular>';
      ```
- [ ] Revogar o vinculo:
      ```sql
      delete from private.family_account_links
      where holder_user_id = '<uuid-do-titular>'
        and family_user_id = '<uuid-do-familiar>';
      ```
- [ ] Conferencia de acesso familiar: nao usar antes de conferir um procedimento
      valido sob a sessao do familiar. `private.is_locality_member` recebe uma
      localidade UUID e usa `auth.uid()`; sozinho nao prova a perda de acesso.
- [ ] Registrar: data, UUIDs envolvidos, motivo da revogacao.

### Nao fazer

- Nao excluir a conta Auth do familiar — ele continua como usuario
  independente.
- Nao revogar sem confirmacao do titular.
- Nao expor dados de vinculo familiar em logs publicos.

---

## 6. Report resolution

Denuncias de conteudo (post, comentario, grupo, DM, pedido de indicacao, resposta de indicacao) chegam via **notificacao in-app** — o denunciante **nao** espera um e-mail externo, o sistema responde dentro da plataforma. O operador revisa e age pelo painel.

O modelo é único: os sete tipos de alvo vivem em `public.reports`. O RPC
`resolve_report(p_report_id, p_operator_user_id, p_action, p_note)` é exclusivo de `service_role`,
reconfere o operador e grava decisão, efeito, avisos e registro numa transação. As ações são
`dismiss` (manter), `hide` (ocultar) e `remove` (remover da comunidade). Ocultar e remover
usam remoção lógica, preservando vínculos e evidência; a intenção fica distinta na auditoria.

O **motivo da denuncia** (H-Task 2, `bd661e3`) e redigido no cliente por `scrubReportReason` e novamente pelo trigger `before insert or update of reason` em `public.reports` como cinto de seguranca server-side. O motivo passa por redacao automatica de CPF; **nao existe filtro de vocabulario** (D21 derrubou o anterior por proibir "patente" e "OM").

### Checklist de resolucao de denuncia

- [ ] Abrir o painel `/painel` (fila única) autenticado como operador (gate duplo: auth + `is_current_user_operator`).
- [ ] A triagem mostra conteudo (trecho de 240 chars), autor (display_name), idade relativa com destaque SLA48h, e quantas denuncias abertas o mesmo alvo ja tem — o sinal mais barato de campanha coordenada (H-Task 4, `94aa2b5`).
- [ ] Item com mais de 48h sem resolucao exige triagem imediata (ver §9 diario).
- [ ] Classificar: conteudo proibido (discurso de odio, assedio, exposicao de dados privados) ou falsa denuncia.
- [ ] **Ocultar** (acao `hide`): marca `is_deleted = true` no alvo via `resolve_report`. A UI some para todos. Cobre **7 alvos** — posts, comments, groups, dm_messages, recommendation_requests, recommendation_replies e, desde a onda G (`20260825185327`), `provider_profile` (a ficha da vitrine sai do ar para todos os escopos).
- [ ] **Dispensar** (acao `dismiss`): marca `status = 'resolved'` sem ocultar. Para falsa denuncia.
- [ ] Os três caminhos emitem `report_resolved` genérico para quem denunciou, sem revelar a ação.
- [ ] O autor recebe `moderation_decision` com a decisão, sem ID da denúncia, motivo, operador ou denunciante.
- [ ] **Remover** (`remove`) retira o conteúdo da comunidade por remoção lógica; o registro permanece.
- [ ] **Diagnostico SQL** (quando o painel nao bastar): preservado como passo de inspecao, NAO como primeiro passo. A coluna do autor e `user_id` (nao `author_id`), e `is_deleted` indica se o conteudo ja foi ocultado por moderacao:

      ```sql
      select id, user_id, group_id, locality_id, content, is_deleted, created_at
      from public.posts
      where id = '<post-id>';
      ```
- [ ] Se exposicao de dados privados (CPF, endereco, patente, organizacao militar): ocultar **imediatamente** via painel e escalar para revisao de incidente (secao 11).

### Como alguem vira operador

A tabela `public.operators` controla o acesso ao painel `(admin)/`. Nao ha UI para isso; a autorizacao e por SQL direto:

```sql
insert into public.operators (auth_user_id, granted_by)
values ('<uuid-do-novo-operador>', '<uuid-de-quem-autoriza>')
on conflict (auth_user_id) do nothing;
```

**Quem autoriza:** decisao do dono do produto. O runbook nao define; documente a politica interna (ex.: "apenas o admin principal concede; revogar com `delete from public.operators where auth_user_id = '<uuid>'`"). O acesso do painel e verificado pelo RPC `public.is_current_user_operator` (`apps/web/app/api/admin/route.ts` e migrations `20260806040949_operator_authorization.sql`, `20260806095803_fix_operator_repromotion.sql`, `20260806100231_restrict_operator_roster.sql`, `20260806111744_is_current_user_operator.sql`).

### Suspensão e recurso — RUN-024 (07/11/2026)

A ficha em `/painel/membros` aplica e encerra suspensões. O estado vive em
`public.profile_suspensions`, com leitura apenas da própria pessoa e escrita pelo servidor.
Não existe coluna de suspensão em `profiles`. O helper `public.is_account_suspended` mantém
o veto das policies existentes e considera o prazo, sem depender do job para liberar escrita.

- [ ] Abrir a ficha pela busca em **Membros** (nome ou e-mail) ou usar **Suspender o autor** no caso da denúncia.
- [ ] Registrar motivo e prazo inteiro entre 1 e 365 dias. O operador não suspende a própria conta.
- [ ] Confirmar o aviso de sucesso na tela. Conflito não é sucesso: recarregar a ficha.
- [ ] Para aceitar recurso, preencher **Motivo para reativar** na ficha e clicar **Reativar conta**.
- [ ] Conferir a ação no registro da ficha. Motivo e prazo ficam restritos à operação.
- [ ] A pessoa recebe aviso in-app sem o motivo interno. A leitura e a Ajuda continuam disponíveis.
- [ ] O prazo libera a escrita automaticamente. O job de cinco minutos registra o encerramento
      por prazo e emite o aviso; suspensões antigas sem prazo exigem encerramento manual.

O recurso continua pelo canal de suporte existente. Quem decide registra o fundamento no encerramento.
O painel não exclui conta ou conteúdo ao suspender.

### Escalacao

---

## 7. Admission decision (H-Task 6)

Admissoes sao a porta de entrada — cada pessoa passa por verificacao de elegibilidade antes de virar membro. A fila do operador existe para os casos que a automacao nao resolve sozinha.

A fila única em `/painel` mostra dois tipos:

1. **Documentos pendentes de decisao** — usuarios que enviaram PDF como excecao (D2 Task 6). O operador aprova ou rejeita com motivo obrigatorio.
2. **Fila de verificacao** — `temporary_error` sem documento, na faixa recolhida do fim. Quem está `pending` sem documento aparece em "Cadastros em análise".

### Ações do operador

| Acao | Quando | RPC chamado |
|---|---|---|
| **Aprovar documento** | documento pending | `decide_verification_document(p_document_id, 'approved', null, p_operator_user_id)` |
| **Rejeitar documento** | documento pending, com motivo | `decide_verification_document(p_document_id, 'rejected', p_reason, p_operator_user_id)` |
| **Rejeitar definitivamente** | fila sem documento, sem perspectiva | `operator_reject_pending(p_user_id, p_operator_user_id, p_reason)` |

### O que o operador NAO faz

- A análise documental é a exceção autorizada quando o Portal não confirma. Não editar o Portal ou pular a análise; decidir pelo RPC do painel.
- A excecao de "rejeitar definitivamente" e para quem esta `pending` ou `temporary_error` ha muito tempo — uma saida forcada quando o operador sabe que nao vai chegar documento.

### Checklist de decisao de admissao

- [ ] Abrir `/painel` autenticado como operador, com segundo fator.
- [ ] Verificar idade relativa — SLA48h; item alem disso exige triagem imediata.
- [ ] Se ha documento: clicar "Aprovar" ou "Rejeitar" com motivo. A funcao exige motivo na rejeicao.
- [ ] Se nao ha documento e ainda nao passou SLA: aguardar. O painel nao refaz a verificacao.
- [ ] Se nao ha documento e ja passou SLA, ou se o reconciliador nao vai resolver: "Rejeitar definitivamente" com motivo. A pessoa recebe `notifications.type='admission_rejected'` e ve o estado em `/onboarding/status`.
- [ ] Registrar: data, operador, uuid, motivo.

### Descarte e registro — RUN-024 (07/11/2026)

- [ ] Abrir o documento pelo link do painel: autenticação de operador e URL assinada de 60 segundos,
      sem cache. O documento não é reescrito, inclusive quando é um PDF assinado.
- [ ] Aprovar ou recusar com motivo na recusa. A decisão grava aviso in-app, registro do operador
      e pedido de descarte na mesma transação; o e-mail continua pelo outbox.
- [ ] O arquivo decidido é removido pelo Storage API. Documentos sem decisão vencem em sete dias e
      também entram na fila de descarte. A marca de remoção só é confirmada após o Storage responder.
      O descarte dos arquivos vencidos ou que falharam **depende do job** abaixo: sem ele, o arquivo
      fica no Storage.
- [ ] Se aparecer descarte pendente, usar **Tentar descartar o arquivo** na tela do caso (o job abaixo também repete).
      A decisão permanece válida; a falha de Storage não apaga a fila nem finge reverter a análise.
- [ ] O job de cinco minutos `bivaque-document-removals` repete até 100 remoções por chamada,
      usando a ponte Vault existente do outbox (`outbox-worker-endpoint` e `outbox-worker-secret`).
      O servidor usa o mesmo `OUTBOX_WORKER_SECRET`; nenhuma chave é devolvida ao navegador.
      Sem essa configuração o job não entrega: configurar e provar no ambiente implantado.
- [ ] Ver o **Registro das ações** dentro do caso: quem, quando, ação, motivo e prazo.
      O histórico não contém o documento nem a identidade de quem denunciou. Só operadores o leem.

As migrations do RUN-024 precisam estar aplicadas antes destes procedimentos.
Confirme as validacoes e migrations do commit implantado antes de usa-los.
`gate --fast` nao prova o lancamento.

### Armadilha conhecida (registrada no plano da Task 6)

Ate 2026-08-21, `decide_verification_document` (migration `20260820000007:82`) checava `public.is_current_user_operator((select auth.uid()))` e o EXECUTE dela era so `service_role`. Sob service_role, `auth.uid()` e NULL — a funcao **nunca funcionou para ninguem**. A migration `20260821000040_decide_verification_document_fix.sql` adicionou `p_operator_user_id uuid` explicito. Se um servidor antes desse fix rodar em producao, o botao "Aprovar documento" e "Rejeitar documento" levantam excecao.

---

## 8. Backup and rollback

### Backup

O banco de producao e hospedado no Supabase. Backups sao gerenciados pelo
Supabase (Dashboard → Database → Backups). Para backup manual:

1. Supabase Dashboard → Database → Backups → Create backup.
2. Anotar timestamp do backup.
3. Verificar que o backup esta acessivel (Download).

Nao ha backup via CLI para o projeto hospedado de producao — apenas para a
stack local de desenvolvimento.

### Rollback de emergencia

**Rollback de banco (Supabase hospedado):**
1. Supabase Dashboard → Database → Backups → selecionar backup → Restore.
2. Confirmar que o restore foi concluido.
3. Executar health checks (secao 9).

**Rollback da aplicacao (Next.js):**
1. Reverter para o deploy anterior no servidor de producao.
2. Verificar que as variaveis de ambiente nao mudaram.
3. Validar o deploy com procedimento de smoke test conferido pelo operador.
   `npx pnpm@11.18.0 test:e2e` usa servidor local e nao comprova producao.

**Rollback local (desenvolvimento):**
```sh
# Destrutivo — apenas local, nunca --linked
npx pnpm@11.18.0 db:reset
npx pnpm@11.18.0 test:db
npx pnpm@11.18.0 db:lint
```

---

## 8. Waitlist communication (outras localidades)

Nao usar como jornada operacional antes de conferir. O painel de chegadas
substituiu o painel de demanda geografica; a tabela legada nao possui status.
A existencia da tabela e da API nao comprova uma jornada ativa.
Nunca compartilhar a lista de espera ou os contatos dela com terceiros.

---

## 9. Daily health checks

Executar uma vez por dia durante o piloto.

### Checklist diario

- [ ] **CI/CD**: Verificar que o ultimo pipeline esta verde (lint, typecheck,
      test, test:db, test:e2e).
- [ ] **Supabase status**: Dashboard → verificar que o projeto esta `Active`
      e sem alertas.
- [ ] **Auth health**: Dashboard → Authentication → Users — verificar que ha
      novos usuarios validos (nem zero nem pico anormal).
- [ ] **Verificacao Portal**: Verificar logs para erros `INVALID_KEY`,
      `TIMEOUT`, `RATE_LIMITED`. Se houver mais de 5 erros em 24h, investigar.
- [ ] **Conexao com Portal**: Acessar `/api/admin/portal-health` autenticado
      como operador e confirmar `status: "ok"` (estados como `invalid_key` e `timeout`; consulte a secao 4 para
      diagnosticar). A chave nunca sai do servidor.
- [ ] **RLS e privacidade**: Acessar `/api/admin/rls-health` autenticado como operador e confirmar `status: "ok"` (ou `degraded` → investigar qual check falhou; `not_configured` → configurar `RLS_PROBE_EMAIL`/`RLS_PROBE_PASSWORD` no env). O probe roda 7 asserções de RLS com um usuário comum (nunca `service_role`) contra o banco de producao: `self_profile`, `private_verification`, `private_family`, `operators_insert`, `is_deleted_update`, `foreign_notifications`, `admissions_queue`. `test:privacy` e `test:secrets` sao suites de codigo, cobertas pelo CI a cada PR — **nao verificam producao**.
- [ ] **Verificacoes pendentes**: Verificar se ha admisssoes estagnadas ha mais
      de 48h sem verificacao concluida. Se houver, diagnosticar (secao 4) e agir.
- [ ] **Denuncias abertas**: Verificar se ha denuncias nao resolvidas. Zero
      denuncias abertas ha mais de 24h e a meta.
- [ ] **Custo do Supabase**: Dashboard → Billing — verificar se o consumo esta
      dentro do plano.
- [ ] **Registrar**: Data, operador, itens com anomalia, acoes tomadas.

### Comandos para health check rapido

```sh
# Executar toda a suite de qualidade local
npx pnpm@11.18.0 lint
npx pnpm@11.18.0 typecheck
npx pnpm@11.18.0 test
npx pnpm@11.18.0 test:secrets
```

---

## 10. Rollback tabletop test decision points

Este exercicio de mesa deve ser executado ANTES do inicio do piloto e repetido
a cada mudanca significativa de infraestrutura. Nao envolve acoes reais no
banco de producao — e uma discussao guiada por checklist.

### Cenario A: Chave do Portal comprometida

- [ ] **Decisao 1**: Quem detecta? (alerta de log? denuncia externa?)
- [ ] **Decisao 2**: Quem tem autoridade para revogar a chave?
- [ ] **Decisao 3**: A aplicacao continua funcionando sem verificacao de novos
      usuarios? Ou pausa novas admisssoes?
- [ ] **Decisao 4**: Quanto tempo entre deteccao e revogacao? Quem executa o
      rodizio?
- [ ] **Decisao 5**: Como os usuarios afetados sao comunicados?
- [ ] **Decisao 6**: O que precisa ser registrado para auditoria posterior?

### Cenario B: Dados privados expostos em post publico

- [ ] **Decisao 1**: Quem detecta? (denuncia de usuario? scan automatizado?)
- [ ] **Decisao 2**: A remocao e imediata ou requer aprovacao? Ate a onda H, ocultar era manual em tres lugares (server action do painel, route de API, RPC via PostgREST direto). Com a Task 3, todas as tres convergem no mesmo RPC `resolve_report(p_action='hide')`. Uma decisao do operador, executada em qualquer superficie, produz o mesmo efeito.
- [ ] **Decisao 3**: O post e removido (soft delete) ou permanentemente
      excluido?
- [ ] **Decisao 4**: O autor e notificado? Como?
- [ ] **Decisao 5**: Ha obrigacao de notificar o titular dos dados expostos?
- [ ] **Decisao 6**: O incidente escala para revisao formal (secao 11)?

### Cenario C: Supabase producao indisponivel

- [ ] **Decisao 1**: O status page do Supabase confirma outage? Ou e problema
      local?
- [ ] **Decisao 2**: Ha um plano de contingencia (fallback para projeto de
      contingencia)?
- [ ] **Decisao 3**: Por quanto tempo o piloto pode operar offline antes de
      pausar novas admisssoes?
- [ ] **Decisao 4**: Quem comunica aos testadores?
- [ ] **Decisao 5**: Quando restaurar, quais health checks validam a
      integridade?

### Cenario D: Usuario verificado tenta convidar familiar nao elegivel

- [ ] **Decisao 1**: O sistema bloqueia automaticamente (nao elegivel)?
- [ ] **Decisao 2**: O operador revisa manualmente ou a rejeicao automatica e
      suficiente?
- [ ] **Decisao 3**: O titular recebe qual mensagem?
- [ ] **Decisao 4**: Ha processo de apelacao?

### Registro do tabletop

Para cada cenario, preencher:

- Data do exercicio:
- Participantes:
- Decisoes registradas (por numero):
- Itens que precisam de acao antes do piloto:
- Itens que dependem de ferramenta ainda nao implementada:

---

## 11. Post-incident review

Aplicavel apos qualquer incidente que envolva: exposicao de dados privados,
comprometimento de chave, outage superior a 1 hora, ou denuncia grave.

### Checklist de revisao pos-incidente

- [ ] **Cronologia**: Registrar linha do tempo com horarios (fuso de Manaus,
      America/Manaus, UTC-4).
- [ ] **Escopo**: Determinar usuarios, tabelas e periodo afetados.
- [ ] **Causa raiz**: Documentar o que permitiu o incidente (erro humano, falha
      de sistema, ataque externo).
- [ ] **Contencao**: Listar cada acao de contencao tomada e seu efeito.
- [ ] **Correcao**: Descrever a correcao aplicada e como foi validada.
- [ ] **RLS e credenciais**: Confirmar que RLS esta ativa em todas as tabelas
      e que nenhuma credencial permanece comprometida.
      ```sql
      -- Verificar RLS ativa em tabelas public
      select tablename, rowsecurity
      from pg_tables
      where schemaname = 'public'
      order by tablename;
      ```
- [ ] **Comunicacao**: Listar quem foi comunicado, quando e como.
- [ ] **Prevencao**: Registrar o que muda no processo, codigo ou ferramental
      para evitar recorrencia.
- [ ] **Arquivamento**: Salvar esta revisao em local acessivel ao time (nao no
      repositorio publico).

---

## 12. Comandos de referencia rapida

```sh
# Qualidade de codigo
npx pnpm@11.18.0 lint             # Biome check
npx pnpm@11.18.0 typecheck        # tsc --noEmit
npx pnpm@11.18.0 test             # unit + privacy + scope + workspaces
npx pnpm@11.18.0 test:unit        # vitest tests/unit
npx pnpm@11.18.0 test:privacy     # vitest tests/privacy
npx pnpm@11.18.0 test:scope       # node --test tests/scope/
npx pnpm@11.18.0 test:secrets     # secrets scanner
npx pnpm@11.18.0 test:e2e         # playwright

# Banco de dados (local, Docker necessario)
npx pnpm@11.18.0 exec supabase start       # Iniciar stack local
npx pnpm@11.18.0 exec supabase stop        # Parar stack local
npx pnpm@11.18.0 db:reset                  # Destrutivo — apenas local
npx pnpm@11.18.0 test:db                   # pgTAP tests
npx pnpm@11.18.0 db:lint                   # Supabase DB lint
npx pnpm@11.18.0 generate:types            # Gerar tipos TypeScript

# Migrations
npx pnpm@11.18.0 exec supabase migration new <nome>

# Build e deploy
npx pnpm@11.18.0 build            # build e export do app, seguido do build web
```

---

## Avisos finais

- Este runbook nao contem segredos, tokens, chaves reais ou amostras de CPF.
- Nao publique capturas de tela do console do Supabase com dados reais.
- Nao copie dados sensiveis para issues publicas ou chats de suporte.
- Em caso de duvida operacional, escale antes de agir em producao.
- O `db:reset` e destrutivo e **nunca** deve ser executado com `--linked`.
