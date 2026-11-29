# ADR-20261114-ci-ciclo-rapido-e-completo-no-fechamento

Status: Aceito por delegação — aguarda ratificação

Data: 14/11/2026

## Contexto

Cada push em PR roda a CI inteira: o job "Install, test, and build" faz install, lint, typecheck,
testes de unidade e varredura de credenciais, e depois sobe a stack Supabase, builda, roda pgTAP,
db:lint e os dois lotes de E2E (16 a 23 min por run, ex.: PR #223 em 16m48s, PR #222 em 23m25s).
O workflow "App mobile-first" roda em paralelo e leva 38 a 45 min (PR #223: 44m55s; PR #222:
38m10s). Cada ciclo de implementação e revisão paga esse custo inteiro, mesmo para mudanças que
não tocam banco nem E2E.

O dono deu instrução direta em 14/11/2026: "Aprimore esse processo, não da pra ter 45min de ci a
cada ciclo. No máximo 5 minutos e roda o teste completo no final do lote".

A mudança desloca QUANDO as verificações de segurança rodam (pgTAP/RLS, E2E de negação, varredura
de credenciais), por isso é tratada como R3 por delegação, com revisão independente e parecer do
security-auditor antes do merge.

## Decisão

1. **Job fast em todo pull_request e push.** Checkout, pnpm, node, install, lint, typecheck,
   typecheck dos specs E2E, `pnpm test` (unidade, privacidade, escopo) e varredura de credenciais.
   Sem Supabase, sem build, sem E2E de navegador. Alvo de 5 min por ciclo; timeout de 10 min.
2. **O job completo mantém TODOS os steps atuais** e o nome "Install, test, and build". Roda
   apenas quando: push na main, workflow_dispatch, ou PR com a label `ci:full`.
3. **Os workflows visuais ganham o mesmo gate.** "App mobile-first" e "HTML R72" rodam apenas
   nas mesmas condições (push main, dispatch, ou label `ci:full`), preservando seus filtros de
   paths.
4. **Aplicar a label dispara o completo.** `on.pull_request.types` passa a incluir `labeled`
   (junto de opened, synchronize, reopened) nos três workflows. Enquanto a label estiver no PR,
   cada push seguinte também roda o completo.
5. **Rito de fechamento.** O coordenador aplica `ci:full` no fechamento do lote, espera o
   completo verde (gate + visuais) e só então mergeia. PR sem a label é ciclo em andamento, não
   está apto a merge. A suíte completa continua pré-requisito de merge (LANCAMENTO.md); o que
   muda é o momento, não a exigência.
6. Runner ubuntu-24.04 (RUN-146) e pin do Playwright 1.51.1 inalterados.

## Alternativas consideradas

1. **Manter tudo a cada push (status quo).** Rejeitada pelo dono: 45 min por ciclo inviabiliza
   o ritmo de lotes.
2. **Filtro por paths no job completo** (rodar só quando o diff toca banco/E2E). Rejeitada:
   frágil — mudança no app pode quebrar E2E da web, dependências compartilhadas escapam do
   filtro, e o diff "inocente" é justamente o que quebra fluxo integrado. Também não dá ao dono
   o controle explícito de "completo no final do lote".
3. **Encolher a suíte completa** (tirar E2E stateful ou os visuais para caber em 5 min).
   Rejeitada: o mandato exige o fluxo completo provado; remover cobertura para acelerar a CI é
   ajustar a régua ao resultado.
4. **Branch protection exigindo o check completo.** Considerada como trava mecânica contra
   merge sem o completo; rejeitada por ora: o rito do quadro envia commits direto para a main
   (`HEAD:main`) e a protection bloquearia esse caminho. A garantia fica no rito de fechamento.
   Reabrir se algum merge acontecer sem o completo verde.

Escolhida: fast sempre + completo por label, o desenho explícito do dono.

## Riscos e custo de reversão

- **Risco principal: mergear com só o fast verde** (esquecer a label). Mitigação: o rito de
  fechamento (label → completo verde → merge) e a regra de que PR sem label não está apto a
  merge. Sem branch protection (alternativa 4), a trava é de processo, não mecânica.
- Regressão que só o completo pega pode sobreviver a vários ciclos dentro do lote; é detectada
  no fechamento, antes do merge. Custo: corrigir no fechamento em vez de no meio do ciclo.
  Aceitável porque o lote é a unidade de trabalho.
- A varredura de credenciais continua em TODO push (dentro do fast); frequência inalterada.
- Reversão: um commit de revert (só workflows). Sem dado, sem migração, sem dependência.

## Métrica de sucesso e condição de reabertura

- Job fast em até 5 min por ciclo, medido no PR do lote RUN-147; completo e visuais apenas no
  fechamento (ou push na main).
- Reabrir se: um merge acontecer sem o completo verde, ou o fast passar de 5 min de forma
  sistemática.

## Prova

No PR do lote RUN-147: sem a label, só o fast roda (duração medida); com a label `ci:full`, o
completo e os visuais rodam. Registrado no cartão RUN-147.

## Revisão e auditoria

Implementação delegada pelo contrato `RUN-147`. Antes do merge: revisão independente por outro
modelo e parecer do `security-auditor` sobre o diff entregue, registrados em
[RATIFICACAO.md](RATIFICACAO.md).
## Emenda de 16/11/2026 (HRN-005)

Medição de 14 a 16/11 sobre 492 runs (`.work/orq/relatorios/diagnostico-ci.md`): o desenho de
14/11 funcionou no wall time do ciclo, mas deixou quatro fontes de falso vermelho e de custo. A
decisão de 14/11 fica de pé; esta emenda acrescenta quatro medidas e torna mecânica a trava que
era rito. Nenhuma verificação é removida — muda quando roda e como o resultado aparece.

1. **Cancelamento por PR.** `pull-request-ci.yml`, `bivaque-app-visual-smoke.yml` e
   `bivaque-r72-mobile-comparison.yml` ganham `concurrency` agrupado por workflow e número do PR,
   com `cancel-in-progress` verdadeiro **somente** em `pull_request`. Push na main nunca é
   cancelado: cada árvore da main precisa da própria prova. Deixa de verificar apenas árvores
   intermediárias do mesmo PR já superseded pelo push seguinte — o último run prova a última
   árvore. Ganho medido: ~895 min de parede em runs obsoletos na janela do diagnóstico.
2. **Claude Review sob demanda.** O job `review` só executa com a variável de repositório
   `CLAUDE_REVIEW_ENABLED=true` ou com a label `review:claude` no PR. Sem isso o check aparece
   pulado. Motivo: 93 de 93 runs falharam desde 14/11 (chave/saldo), e um check sempre vermelho
   ensina a ignorar vermelho. **Religar é ato do dono** (criar a variável com a chave válida).
   Deixa de verificar: a revisão automática por modelo no PR — coberta pelo rito (revisor
   independente por outro modelo), nada some que o rito não exija.
3. **Label `ci:full` removida no merge.** Workflow novo `ci-label-cleanup.yml`, em
   `pull_request: closed` com `merged == true`, remove a label com permissão mínima de
   `pull-requests: write`. Enquanto a label vive no PR aberto, cada push segue rodando o completo
   (decisão 4 de 14/11 intacta); a remoção acontece depois do merge verde. Ganho: 1477 runner-min
   em 40 completos repetidos por 24 branches que herdaram a label. Falha na remoção vira aviso,
   nunca vermelho na main.
4. **Cache de navegadores e de imagens.** `actions/cache` em `~/.cache/ms-playwright` com chave
   pela versão pinada do Playwright (1.51.1, em `package.json`) e pelo lockfile; em
   `/tmp/supabase-images.tar` com chave pelo conjunto de tags do CLI pinado (2.107.0). O
   `playwright install --with-deps` e o pre-pull com backoff ECR→Docker Hub continuam como
   fallback do cache miss, e o `docker save` grava o conjunto no fim do pull. Ganho estimado:
   ~6 a 8 runner-min por run completo e ~3 no Visual (diagnóstico §P4). Nada deixa de verificar:
   mesmos bytes, mesmas tags, `supabase start` e o drift de types seguem rodando.
5. **Trava de merge mecânica.** `scripts/agents/merge-seguro.mjs` recebe o número do PR e
   confere pela API, no SHA do head, o PR CI completo (job `ci-core` presente e verde **e** o
   agregador "Install, test, and build" verde — é ele que reprova quando um viewport do
   `e2e-stateful` cai) e o Visual Smoke verde — ou ausente por paths, quando o PR não toca
   `apps/app`. Só então mergeia por squash com o SHA completo; qualquer outro estado é recusa
   com mensagem. Isso substitui o rito da decisão 5 sem adotar branch protection: a
   **alternativa 4 continua escolhida**, e o motivo dela (o quadro envia `HEAD:main`) segue
   valendo.
6. **Flake absorvido fica visível.** Depois de cada passo de E2E no CI, um passo lê o relatório
   JSON do Playwright e emite `::warning::` por teste que só passou no retry, sem mexer no código
   de saída do job. `retries` continua 1 e `fail-on-flaky-tests` continua desligado (diagnóstico
   §P5: subir rigor agora transformaria flake absorvido em vermelho novo enquanto a causa
   Kong↔PostgREST estiver aberta).

Fora desta emenda, por decisão do coordenador: painel semanal (P6), quarentena (P7) e pular
re-prova de árvore idêntica (P8) ficam para lote seguinte.

Prova: `tests/scope/workflows-ci.test.mjs` lê os YAML e prova concurrency, gate do Claude,
limpeza da label e presença dos fallbacks de cache; `tests/scope/merge-seguro.test.mjs` prova os
casos verde, vermelho, pendente, Visual ausente por paths e SHA divergente com a API simulada;
`tests/scope/anotar-flakes.test.mjs` prova a anotação com relatório de exemplo. A prova de
execução (push novo cancela o anterior, cache hit no segundo run, Claude pulado) corre no PR
deste lote e é registrada no cartão HRN-005.

## Emenda de 18/11/2026 (HRN-007)

Decisão do dono (18/11, cartão de decisão "CI leve para PRs sem código"): PR que só toca quadro,
documentação fora de `docs/legal/`, `*.md` da raiz e `AGENTS.md`/`CLAUDE.md` fora de `apps/` e
`packages/` não sobe a stack. A lista vive em `scripts/ci/pr-leve.mjs` e é lida da base do PR.
Nesse PR, `ci-core` e `e2e-stateful` pulam mesmo com `ci:full`, e o agregador "Install, test, and
build" roda e exige a classificação e os Fast checks verdes, então o check nunca fica pendente. O
merge-seguro aplica a mesma classificação, contando o nome antigo dos renomeados, e aceita Fast
checks + agregador verdes. Qualquer arquivo fora da lista devolve o PR ao rito completo; push na
main continua com o completo. Prova: `tests/scope/pr-leve.test.mjs`, os casos leves de
`tests/scope/merge-seguro.test.mjs` e a guarda em `tests/scope/workflows-ci.test.mjs`.

## Emenda de 29/11/2026 (HRN-008)

Decisão do dono em 29/11 (opção A do diagnóstico de CI, thread do projeto): o completo volta a
rodar em TODO PR não leve, desde o primeiro push — a label `ci:full` deixa de ser condição do PR
CI e passa a valer só para o Visual Smoke. A decisão de 14/11 fica de pé no que a motivou (o fast
é o ciclo de implementação; o completo continua pré-requisito de merge); o que cai é o rito de
"aplicar a label no fechamento", que a medição desmentiu.

Motivo, dos números de 22 a 28/11 (`gh run list --limit 300`): em pull_request, o PR CI completo
falhou em 10 de 40 runs concluídos e o Visual Smoke em 8 de 23 — sempre DEPOIS da label aplicada
no fim do lote. O PR #343 estava verde às 12:59 só com o fast e quebrou às 15:02 ao receber a
label: o verde que o ciclo inteiro mostrava não provava nada, e cada fechamento virava loteria
de flake com o run mais caro do repositório (~79 min de runner por run, 7 shards). "Provas do
app de loja" falhou 10 de 12 em pull_request — gatilho que não prova nada e só queima runner.

1. **PR CI completo sempre.** `ci-core` e `e2e-stateful` rodam em todo pull_request não leve,
   com ou sem label; o agregador "Install, test, and build" roda em TODO pull_request e reprova
   quando qualquer parte falha ou é cancelada. O evento `labeled` sai do `on:` do PR CI: nenhuma
   label muda o que ele executa. PR leve (emenda de 18/11) segue igual: fast + agregador.
2. **Visual de PR enxuto.** Sem a label, o PR roda a suíte inteira restrita a
   `--project=mobile-375 --project=desktop-1440`, em 2 shards (job `visual-enxuto`); os 7
   shards com todos os projetos ficam para push na main, `workflow_dispatch` e PR com a label
   (job `visual`). O check "App mobile-first / 320-360-375-430-768-1440" preserva o nome, agrega
   o lote que rodou e reprova qualquer shard executado que falhe.
3. **Provas do app de loja saem do pull_request.** O gatilho de PR sai do workflow;
   `workflow_dispatch` permanece — o app de loja se prova no fechamento, na mão.
4. **merge-seguro segue mecânico, agora sem exigir a label.** Aceita ci-core + agregador verdes
   e Visual Smoke verde (lote enxuto ou completo — o check é o mesmo) ou ausente por paths; a
   recusa por completo ausente aponta o push que dispara o run, nunca a label.
5. A label `ci:full` e o `ci-label-cleanup.yml` continuam: a label agora só amplia o Visual
   Smoke de um PR para o lote completo, e a limpeza pós-merge evita que branches herdem esse
   lote caro sem querer.

Condição de reabertura: o custo de runner subir (medir min/run e runner-min por fechamento nas
janelas seguintes) ou a taxa de falha pós-merge na main subir — quebra que o completo de PR
deveria ter pegado antes do merge. Prova: `tests/scope/workflows-ci.test.mjs` (completo sem
label, lote enxuto vs. completo, provas de loja fora do PR), `tests/scope/app-suite-ci.test.mjs`
(suíte inteira dos seis tamanhos amarrada ao lote da main) e `tests/scope/merge-seguro.test.mjs`
(recusa sem falar em label). A prova de runtime — PR CI completo verde sem label e Visual com 2
shards no mesmo SHA — corre no PR deste lote e é registrada no cartão HRN-008.

## Emenda de 29/11/2026 (HRN-009)

Decisão do dono em 29/11 (opção A: filtro por caminho — "29 minutos ainda é muito tempo para
mudanças pequenas"): o Visual Smoke de PR deixa de disparar em qualquer arquivo sob `apps/app/**`
e passa a disparar só nos caminhos visuais. O PR que mexe só em lógica, teste de unidade, docs ou
texto fora da lista não sobe o lote enxuto de ~29 min de runner (run 46212470785); o push na
main e o `workflow_dispatch` continuam com o lote completo e sem filtro. A emenda HRN-008 fica de
pé inteira; o que muda é quando o Visual de PR vale a pena.

1. **A lista visual.** `on.pull_request.paths` do `bivaque-app-visual-smoke.yml` passa a ser
   exatamente: `apps/app/src/**/*.tsx`, `apps/app/src/**/*.css`, `apps/app/components/**`,
   `apps/app/lib/**/*.tsx`, `apps/app/lib/movimento.ts`, `apps/app/lib/assets.ts`,
   `apps/app/lib/icones.ts`, `apps/app/public/**`, `apps/app/index.html`,
   `apps/app/vite.config.ts`, `apps/app/components.json`, `apps/app/playwright.config.ts`,
   `apps/app/tests/e2e/**`, `packages/tokens/**`,
   `.github/workflows/bivaque-app-visual-smoke.yml` e `pnpm-lock.yaml`. Tela, componente visual,
   estilo, recurso estático, config visual do app, spec visual, tokens, o próprio workflow e o
   lockfile. Nada mais muda no workflow: jobs, steps, pins, timeouts, shards e nomes de checks
   seguem como na emenda HRN-008.
2. **Só o PR é filtrado.** Push na main e `workflow_dispatch` rodam o lote completo dos seis
   tamanhos em toda árvore, sem filtro de caminho.
3. **merge-seguro espelha a lista.** `GLOBS_DO_VISUAL`/`CAMINHOS_DO_VISUAL` em
   `scripts/agents/merge-seguro.mjs` descreve a mesma lista, na mesma ordem; o guard de escopo
   `tests/scope/workflows-ci.test.mjs` falha se workflow e script divergirem. A trava aceita a
   ausência do Visual exatamente nos casos em que o workflow não dispara: os casos de
   `tests/scope/merge-seguro.test.mjs` mostram o positivo (PR de `apps/app/lib/api/cliente.ts`,
   `apps/app/tests/casca-cidade.test.ts` e `docs/x.md` mergeia sem Visual) e o negativo
   (`apps/app/src/inicio/x.tsx`, `apps/app/src/styles.css`, `packages/tokens/x.ts` e
   `apps/app/tests/e2e/x.spec.ts` recusam sem Visual).

Motivo: a medição da emenda HRN-008 — o lote enxuto custa ~29 min de runner, e a maioria dos
PRs do ciclo toca lógica ou teste de unidade sob `apps/app` que o Visual não prova; pagar os
2 shards por qualquer arquivo do app mantém o feedback caro sem devolver prova visual.

Risco aceito: regressão de fluxo do app causada por mudança só de lógica (por exemplo
`apps/app/lib/api/*.ts`) não aparece mais no Visual do PR — aparece no lote completo da main, que
continua em todo push. Condição de reabertura: quebra pós-merge na main que o Visual de PR teria
pegado antes do merge, ou o dono rever o custo/benefício com novos números de runner. Prova:
`tests/scope/workflows-ci.test.mjs` (paths do PR idênticos aos da trava; push e dispatch sem
filtro), `tests/scope/merge-seguro.test.mjs` (positivo e negativo por caminho) e o run real do PR
deste lote — que toca o próprio workflow, então o Visual roda — com o PR CI completo verde,
registrado no cartão HRN-009.
