# @bivaque/tokens

Tokens do Design System Bivaque (V4, tema claro único): cor, fonte, raio, espaço, sombra e movimento.

- `tokens.css`: variáveis `--bv-*` e as duas fontes (Newsreader e Plus Jakarta Sans, subset PT-BR, OFL em `fontes/`).
- `tipografia.css`: os 10 papéis (`bv-display`, `bv-h1`, `bv-h2`, `bv-title`, `bv-body`, `bv-body-sm`, `bv-label`, `bv-caption`, `bv-nav`, `bv-price`).
- `tests/contraste.test.ts`: prova WCAG de cada par usado (texto ≥ 4,5:1; limite de controle e foco ≥ 3:1).

Uso no app: `import "@bivaque/tokens/index.css"`. Fora deste pacote, só `var(--bv-*)`.

Regras de uso: `hairline` só decora; limite de controle usa `border`. Terracota só no Criar e em acento
editorial. Estado de erro, aviso e sucesso sempre com ícone e texto.
