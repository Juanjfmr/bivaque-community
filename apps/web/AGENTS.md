<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# apps/web — servidor e administração

Regras da raiz ([AGENTS.md](../../AGENTS.md)) valem primeiro. Next.js 16.3, React 19, runtime de servidor.

## O que mora aqui

- **Servidor:** login e sessão, checagem do Portal da Transparência, processamento de mídia
  (`sanitize-image`), exclusão de conta, workers e as rotas de API que o app chama.
- **Administração** e **páginas legais**.
- HeroUI: só no painel do operador (`app/(admin)/`, legado congelado); as travas em `tests/scope` reprovam biblioteca de interface nova e valor visual solto. A interface nova usa só o Design System Bivaque. O que saiu está em [LEGADO.md](../../docs/LEGADO.md).

## Regras do servidor

- `service_role` é privilégio, não identidade do chamador. Ações e rotas privilegiadas resolvem o
  chamador autenticado real no contexto do servidor. Nunca confie em identidade, papel, localidade,
  propriedade ou autorização vindas de `FormData`, query, campos ocultos ou estado do cliente.
- Rotas novas de API seguem o contrato do ADR da SPA (§5) com testes positivos e negativos.
  A validação de uma ação mora num único módulo.
- Não descarte em silêncio erros do Supabase/PostgREST em caminhos críticos; consulta que falhou
  exibida como estado vazio é bug.
- Leia a documentação do Next instalada antes de usar APIs que possam ter mudado. Trabalho de banco
  segue também [supabase/AGENTS.md](../../supabase/AGENTS.md).

## Prova

Existir não é evidência; comportamento em execução é. Lógica pura → teste unitário; servidor →
teste de integração/API; navegação, formulários, hidratação → Playwright; persistência e autorização →
prova de banco mais prova em execução na fronteira. O E2E usa `supabase/seed.sql`; o pgTAP usa fixtures
transacionais próprias; nunca reaproveite UUIDs de fixture no E2E.
