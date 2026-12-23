---
id: ADR-20261110-superficie-publica-do-proxy
status: Aceito
Situação hoje: "Vigente quanto às fronteiras e à guarda das APIs; a superfície de /landing foi removida e /convite deixou de ser público pelo [ADR-20261118](ADR-20261118-convite-familiar-so-no-app.md)."
risk: R2
owner: Juan
approved_at: 2026-11-10
expires_at:
linked_plan: docs/agents/tasks/SEC-010.task.yml
critic_verdict: pending
critic_review:
---

# A superfície pública do proxy

## Decision

**Uma fonte única para a superfície pública, modos explícitos e postura por
rota.** O proxy deixa de ter lista própria; ele importa predicados de
`apps/web/lib/security/route-surface.ts`.

### 1. Modos da entrada pública

`PUBLIC_SURFACE` declara cada entrada com um modo:

- `exata` — casa o caminho e a variante com barra final (`/login`, `/login/`).
  Não casa subárvore. Usado em `/login`, `/signup`, `/recuperar-senha`,
  `/nova-senha`, `/auth/callback`, `/auth/callback-error`, `/consent`,
  `/privacidade`, `/codigo-de-conduta`, `/conta-apagada`, `/convite` (removido em 18/11 pelo
  ADR-20261118-convite-familiar-so-no-app), `/ajuda`, `/termos-de-uso` (adicionado em 25/11 pelo
  ADR-20261125-textos-legais-v3-e-termo-de-uso),
  `/favicon.ico` e `/icon.svg`. `/auth/callback` e `/auth/callback-error` são
  entradas explícitas; `/auth/confirmar-email` **não** é pública e continua no
  portão.
- `pasta` — casa o caminho e a subárvore com fronteira (`/api`, `/api/...`).
  Usado em `/api`, `/prestador-convite` e `/app`.
- `ativos` — casa apenas a subárvore, nunca o caminho exato. Usado em `/_next`, espaço de assets.

`casaFronteira` é a comparação única: igualdade após normalizar uma barra final
ou `startsWith(`${base}/`)`. `isPublicPath` normaliza a barra inicial e aplica o
modo. `entradaEmAndamento` e `areaDoPrestador` são os dois allowlists internos
do funil e da área do prestador, também com fronteira.

### 2. `/landing` é espaço de assets, não página

Histórico: a landing e seus assets foram removidos. `/landing` exato redireciona para `/`; a subárvore não é pública.

### 3. Bypass só em development

`BIVAQUE_AUTH_BYPASS=true` só entrega `NextResponse.next()` quando
`NODE_ENV === "development"`. Em `test`, `production` ou `NODE_ENV` ausente, a
resposta é 503 (`text/plain`), com `console.error` explícito e **sem**
`x-middleware-next`. Variável ausente ou `false` não muda nada. O comportamento
é provado nos quatro estados em
`tests/unit/onboarding/proxy-portao-do-app.test.ts`, inclusive que a resposta
não é `NextResponse.next`.

### 4. `/api` continua público no proxy, com postura declarada por rota

O proxy não ganha guarda de API; o portão de cada handler continua sendo o do
handler. O manifesto `apps/web/lib/security/api-surface.ts` classifica cada rota, sua guarda e prova negativa ou motivo de ser pública.

O teste do manifesto deve falhar para rota sem classificação, classificação órfã, marcador ausente, prova inexistente ou rota pública sem motivo.

### 5. Drift de redirect de configuração é registrado, não removido

`apps/web/next.config.ts` mantém os redirects de `/login`, `/signup`,
`/recuperar-senha`, `/nova-senha` e `/onboarding*`. Consequência: a decisão
dessas rotas é do redirect de configuração, e a lista do funil no proxy não é
observável por HTTP. O drift está registrado aqui e no corpo do PR; o E2E prova
a decisão do proxy nas rotas que a configuração não intercepta (`/community`,
`/prestadorx`, `/landing` exato e `/landing/*`) e afirma o drift em
`/onboarding/status` e `/onboarding/statusx` (ambas 307 para `/app/entrar`,
antes do portão). Remover os redirects é outro lote; este não o faz.

### 6. Prestador não perde alcance

`areaDoPrestador` aceita a subárvore `/prestador` e `/prestadores`. O cartão
proíbe ampliar a superfície, mas `/prestadores/[id]` já era alcançável pela
comparação solta anterior e é página real de membro
(`apps/web/app/(shell)/prestadores/[id]/page.tsx`, ligada em explorar/servicos,
negocio/business-form, pedidos/novo, city-reference e deep links). Fechar
`/prestadores` seria regressão de alcance, não endurecimento; `/prestadorx`
continua recusado.

## Reopen condition

Reabrir esta decisão se: uma nova entrada pública for necessária; uma rota de
API precisar sair de `/api` público ou ganhar postura nova; o Next mudar a
semântica de matcher/proxy; os redirects de configuração forem removidos e a
lista do funil passar a ser alcançável; ou o bypass passar a ser necessário em
ambiente que não seja `development`.

## Approval

Lote SEC-010 (PROXY-SURFACE-RISK), risco R2, autorizado pelo contrato
`docs/agents/tasks/SEC-010.task.yml` validado em 2026-11-10
(`node scripts/agents/task-contract.mjs` → ok, R2, retry 2). A revisão
independente registra `critic_verdict` no cartão PROXY-SURFACE-RISK antes do
merge; o cartão só vira `done` no merge do coordenador. R2 não exige
`security-auditor` porque este lote não toca banco, migração, RLS nem credencial
de worker.
