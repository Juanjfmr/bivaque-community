# Contrato visual de UI

Este bloco vai ao final de todo prompt de lote de UI. Pré-requisitos: prints de referência em `.visual/referencia/<tela>.png` (fora do git), servidor em `127.0.0.1:3000`, sessão logada opcional via `PLAYWRIGHT_STORAGE_STATE=.visual/auth.json` (ignorado pelo git) e MCP `playwright` em `.mcp.json`.

## Contrato obrigatório de verificação visual (Lote de UI)
1. **Referência e linha de base:**
   - Antes de editar código, abra a imagem de referência em `.visual/referencia/<tela>.png` e rode:
     `node scripts/captura-beta.mjs <lote> antes <rotas>`
   - Leia os PNGs gerados em `.visual/beta/<lote>/antes/` (`375x812` e `1440x900`).
2. **Fronteira do transplante:**
   - Altere apenas a camada de apresentação em `allowed_paths`, seguindo `docs/GUIA-VISUAL.md` no **tema claro**.
   - NÃO modifique `lib/dados/`, `lib/api/`, `lib/nativo/`, roteamento ou modelos de domínio.
   - NÃO crie entidades do protótipo fora do escopo (sem `Dossiês`, `Bilhetes de confiança` ou `Caderno de chegada`).
   - Invariantes: zero `backdrop-filter`, inputs `>= 16px`, `100svh`, `safe-area-inset`, `lucide-react` (`strokeWidth={1.75}`), contraste WCAG 2.2 AA e alvos interativos `>= 44px`.
3. **Inspeção visual ao vivo + evidência depois:**
   - Após editar, rode `npx pnpm@11.18.0 app:export` (se estiver testando via `apps/web` em `:3000`) e execute:
     `node scripts/captura-beta.mjs <lote> depois <rotas>`
   - Abra e compare lado a lado (visão) os PNGs de `depois/` contra `.visual/referencia/<tela>.png` e `antes/`.
   - Use o MCP `playwright` se precisar inspecionar elementos específicos ou estados interativos (folhas, filtros, erros).
4. **Critério binário de aceite (não encerrar o lote sem tudo verde):**
   - `overflowPx === 0` em `375x812` e `1440x900` (`relatorio.json` com exit code 0);
   - zero `alvosPequenos` nos controles principais da tela;
   - `npx pnpm@11.18.0 gate` verde;
   - relatório final listando: diferenças resolvidas frente ao protótipo, desvios intencionais (por modelo de dados real) e caminho dos PNGs em `.visual/beta/<lote>/depois/`.
