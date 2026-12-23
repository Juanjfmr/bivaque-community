# @bivaque/tokens

Tokens do Design System Bivaque (tema claro único): cor, fonte, raio, sombra e movimento.

- `tokens.css`: variáveis `--bv-*` e a fonte Archivo (variável 400–800, OFL em `fontes/`).
- `tests/contraste.test.ts`: prova WCAG dos pares usados (texto ≥ 4,5:1; limite de controle e foco ≥ 3:1).

Uso no app: `import "@bivaque/tokens/index.css"`. Toda cor literal mora neste pacote; fora dele, só
`var(--bv-*)` ou as classes do Tailwind que o app gera a partir dessas variáveis
(`apps/app/src/ds/ds.css`).

## Espaço

Padding, margin e gap usam só 2, 4, 8, 12, 16, 24, 32, 40, 48 e 64 px (classes `0.5`, `1`, `2`,
`3`, `4`, `6`, `8`, `10`, `12`, `16`). Até 8 dentro das peças, 12 a 24 entre itens, 32 ou mais
entre seções. Grupos se separam por espaço; divisória só onde ajuda uma lista densa. Tamanhos
(altura, largura, ícone) não entram na escala. Área segura e compensação de borda podem usar
`calc`, `var` ou `env`. A trava está em `tests/scope/interface-v2.test.mjs`.

## Toque e letra grande

Todo controle tem área de toque de 48 × 48 px ou mais; o desenho pode ser menor, sem que as áreas
vizinhas se sobreponham. Altura de caixa com texto é mínima (`min-h`), e as medidas vêm em rem,
para acompanhar a letra do aparelho.

Regras de uso: `linha` só decora; limite de controle usa `contorno`. Estado de erro, aviso e sucesso
sempre com ícone e texto. Verde-telha na ação principal; Céu como acento sobre fundo escuro ou faixa.
