# Clubes militares: design aprovado

Design da área do sócio, aprovado pelo dono em 23/12/2026 e guardado para implementação futura. As
regras estão em [F13](../F13-clubes.md). **Nada desta pasta entra no app, no build ou no lançamento.**

Clubes, pessoas, preços, pratos, jogos e códigos são inventados.

## Telas

| Tela | Imagem |
|---|---|
| Início | [inicio](telas/inicio.webp), [associação vencida](telas/associacao-vencida.webp) |
| Reservar | [espaços](telas/reservar.webp), [dia e horário](telas/espaco.webp), [revisão](telas/revisar-reserva.webp), [reserva](telas/reserva.webp) |
| Convidar | [convite](telas/convite.webp), [sem internet](telas/sem-internet.webp) |
| Agenda | [eventos](telas/agenda.webp), [jogo aberto](telas/jogo-aberto.webp) |
| Carteirinha | [carteirinha](telas/carteirinha.webp) |
| Mais | [menu](telas/mais.webp), [cardápio](telas/cardapio.webp), [pedido](telas/pedido-da-cantina.webp), [mensalidade](telas/mensalidade.webp) |
| Entrada | [entrar em um clube](telas/entrar-em-um-clube.webp), [escolher o clube](telas/escolher-clube.webp) |
| Erro | [não carregou](telas/erro.webp) |

## Código de referência

`referencia/` é a parte do clube no protótipo, copiada sem mudança. Não compila sozinha: importa o
Design System e o estado do protótipo (`@/ds`, `@/app/store`), que não estão aqui. Fica fora do
Biome por isso.

| Pasta | O que tem | Na implementação |
|---|---|---|
| `data/clube.ts` | Regras puras e dados de exemplo | As regras vão para `packages/domain` e o servidor; os exemplos saem |
| `app/clube.ts` | Ações, com a conferência da regra ao gravar e ao desfazer | Viram rotas da API |
| `screens/clube` | Telas e folhas | Refazer em `apps/app/src/telas/clube` com `apps/app/src/ds` |
| `assets/clube` | Cena do clube e recortes dos lugares | Podem ser usados como estão |
| `provas` | Roteiros que conferiram o protótipo | Base para os testes de ponta a ponta |

`clubeResponde`, em `app/clube.ts`, faz o papel da secretaria no protótipo e não deve ir para o app.

## O que falta resolver antes de implementar

- Conferir com um clube de verdade limites, convites por categoria, prazos e preços.
- Desenhar a gestão do clube e a portaria.
- Dar a cada clube a própria imagem: os três do protótipo usam a mesma cena.
- Testar em celular real.
- Corrigir três textos que passam da largura a 360 px com letra em 200%: a linha Mensalidade e os
  títulos compactos de "Entrar em um clube" e "Família e associação".
