# AGENTS.md — Bivaque Community

Responda em português brasileiro. Preserve alterações de outras sessões e examine o diff antes de editar.

## Fontes

- [Lançamento](docs/LANCAMENTO.md): escopo e definição de pronto.
- [Produto](docs/produto/): especificação por jornada. Mudou o comportamento, muda a especificação no mesmo PR.
- [Decisões](docs/decisoes/): só o que é caro desfazer. Leia a régua antes de propor ADR; só o dono aceita.
- [Operação](docs/operacao/): runbooks, com dono e data da última conferência.
- [Decisões antigas](docs/decisions/): contratos técnicos e de segurança que valem até a migração.
  Pasta congelada: não crie arquivo nela.
- [Backlog](docs/BACKLOG.md): pendências abertas, até virarem issues.
- [Legado](docs/LEGADO.md): o que saiu na limpeza e onde recuperar no histórico.

## Arquitetura

- `apps/app`: telas novas em `src/telas`, sessão e guarda em `src/sessao`; o Design System fica em
  `src/ds` (vitrine em `/app/dev/ds`, só em desenvolvimento). O Capacitor 8 usa o mesmo build.
- `apps/web`: Next.js com servidor, autenticação, API, administração e páginas legais.
- `supabase/`: banco, RLS, migrations e testes de banco.
- `packages/contracts` e `packages/domain`: contratos e regras compartilhados.
- `packages/tokens`: tokens do Design System (cor, fonte, raio, espaço, movimento) e prova de contraste.
- Aparência: só o Design System Bivaque.
- HeroUI: só no painel do operador (legado congelado); as travas em tests/scope reprovam biblioteca de interface nova e valor visual solto.

## Segurança e dados

- BLOCK-AFFILIATION: Força e OM só aparecem a outros membros se o próprio dono ligar cada chave (desligadas por padrão), e somente no perfil para leitor de nível 2; nunca em lista, pergunta, resposta ou anúncio.
- RLS habilitada e forçada; minimize privilégios e use o cliente do usuário sob RLS.
- Nunca persista CPF cru, payload do Portal ou OM inferida. Não grave segredos no repositório.
- Portal da Transparência só no servidor; testes usam dados sintéticos e fixtures.
- Não use dados pessoais reais, CPF real ou banco de produção em testes.
- Não altere migrations aplicadas; crie outra. Colunas de escopo e suas políticas entram juntas.
- A schema `private` não é exposta pela Data API; conceda apenas helpers autorizados.
- API: um resolvedor de sessão aceita cookie web ou bearer token; conflito é recusado,
  token inválido nunca recorre ao cookie, e `service_role` exige autorização explícita.
- Escritas por cookie exigem Origin permitido e cabeçalho do app; CORS é explícito,
  sem wildcard com credenciais. Proteja mídia com URL assinada curta ou fetch autenticado.
- Uploads de imagem passam por `sanitize-image`; validações comuns ficam compartilhadas.
- Localização privada serve ao cálculo próprio; endereço de anúncio segue a escolha do anunciante.
- Publicação, submissão às lojas, contas, senhas, chaves e parecer legal cabem ao dono.

## Como trabalhar

- Faça o que foi pedido. Outro trabalho que valha a pena vai numa lista no fim, sem ser feito.
- O que dá para desfazer, decida pela opção mais sensata e diga qual foi. Pergunte antes do que não dá:
  produção, dados reais, mensagem para fora, exclusão, ou mudança no escopo do lançamento.
- Avalie por conta própria o que outro agente ou revisor disser; confira no código antes de acatar.
- Merge só por `node scripts/agents/merge-seguro.mjs <PR>`, que confere o CI no commit exato.
- `.claude/hooks/bash-guard.mjs` barra comandos sem volta. Se ele bloquear, não contorne: diga o que
  precisa e por quê.

## Validação

- Durante o trabalho, rode uma vez os testes do que mudou. No fim, rode o gate completo uma vez.
- Não repita teste que já passou sem mudança depois dele, nem faça medição que ninguém pediu.
- Migration, RLS, autenticação e bug difícil de reproduzir: confira o quanto for preciso.

- `npx pnpm@11.18.0 gate` — lint, tipos, build, testes e segredos.
- `npx pnpm@11.18.0 test:db` — testes de banco local.
- `npx pnpm@11.18.0 db:lint` — lint de banco local.
- `npx pnpm@11.18.0 test:e2e` — E2E web.
- `npx pnpm@11.18.0 test:visual` — fotos das quatro abas do app (Docker em Linux). Mudou a tela de
  propósito, atualize as referências no mesmo PR: [runbook](docs/operacao/fotos-das-abas.md).
- Não resete banco compartilhado ou remoto; comandos de banco usam somente stack local.
- Inclua testes positivos e negativos para permissões e caminhos de falha relevantes.
