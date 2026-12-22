# @bivaque/tokens

Tokens do Design System Bivaque (tema claro único): cor, fonte, raio, sombra e movimento.

- `tokens.css`: variáveis `--bv-*` e a fonte Archivo (variável 400–800, OFL em `fontes/`).
- `tests/contraste.test.ts`: prova WCAG dos pares usados (texto ≥ 4,5:1; limite de controle e foco ≥ 3:1).

Uso no app: `import "@bivaque/tokens/index.css"`. Toda cor literal mora neste pacote; fora dele, só
`var(--bv-*)` ou as classes do Tailwind que o app gera a partir dessas variáveis
(`apps/app/src/ds/ds.css`).

Regras de uso: `linha` só decora; limite de controle usa `contorno`. Estado de erro, aviso e sucesso
sempre com ícone e texto. Verde-telha na ação principal; Céu como acento sobre fundo escuro ou faixa.
