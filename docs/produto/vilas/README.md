# Bivaque Vilas: protótipo da área do morador

Protótipo guardado em 24/12/2026 para a **v3**, a pedido do dono. As regras estão em
[F14](../F14-vilas.md). **Nada desta pasta entra no app, no build ou no lançamento.**

A vila, as pessoas, as placas, os avisos, as votações e os códigos são inventados.

## Telas

| Tela | Imagem |
|---|---|
| Início | [topo](telas/inicio.webp), [inteiro](telas/inicio-inteiro.webp), [recusar entrada](telas/recusar-entrada.webp), [sem nada marcado](telas/inicio-vazio.webp) |
| Visitas | [quem vem](telas/visitas.webp), [liberar](telas/liberar-entrada.webp), [código](telas/codigo-do-visitante.webp), [quem entra sempre](telas/quem-entra-sempre.webp), [histórico](telas/historico.webp) |
| Encomendas | [lista](telas/encomendas.webp), [encomenda](telas/encomenda.webp) |
| Avisos | [lista](telas/avisos.webp), [aviso](telas/aviso.webp) |
| Votações | [lista](telas/votacoes.webp), [votar](telas/votacao.webp), [resultado](telas/resultado-da-votacao.webp) |
| Reservar | [espaços](telas/reservar.webp), [dia e horário](telas/espaco.webp), [revisão](telas/revisar-reserva.webp), [minhas reservas](telas/minhas-reservas.webp) |
| Mais | [menu](telas/mais.webp), [minha casa](telas/minha-casa.webp), [documentos](telas/documentos.webp) |
| Administração | [pedidos](telas/pedidos.webp), [novo pedido](telas/novo-pedido.webp), [acompanhar](telas/pedido.webp) |
| Entrada | [entrar na vila](telas/entrar-na-vila.webp), [pedido em análise](telas/pedido-em-analise.webp) |

## Código de referência

`referencia/` é a parte da vila no protótipo; só os roteiros de `provas` foram ajustados, para receber
o endereço em `APP_URL`. Não compila sozinha: importa o Design System e o estado do protótipo
(`@/ds`, `@/app/store`), que não estão aqui, e peças e a imagem da churrasqueira que estão em
[clubes](../clubes/README.md). Fica fora do Biome por isso.

| Pasta | O que tem | Na implementação |
|---|---|---|
| `data/vila-morador.ts` | Regras puras e dados de exemplo | As regras vão para `packages/domain` e o servidor; os exemplos saem |
| `app/vila.ts` | Ações, com a conferência da regra ao gravar | Viram rotas da API |
| `screens/vila` | Telas e folhas | Refazer em `apps/app/src/telas/vila` com `apps/app/src/ds` |
| `assets/vila` | Maquete, recortes dos lugares e objetos | Podem ser usados como estão |
| `provas` | Roteiros que conferiram o protótipo | Base para os testes de ponta a ponta |

`chegarAlguem` e `vilaResponde`, em `app/vila.ts`, fazem o papel da portaria e da administração no
protótipo e não devem ir para o app.

## O que falta resolver antes de implementar

- Conferir com uma vila de verdade os limites, os prazos, o voto por casa e se há taxa.
- Desenhar a portaria e a administração.
- Decidir o que acontece quando ninguém da casa responde à portaria.
- Dar a cada vila a própria imagem: o protótipo tem uma maquete só, sempre de dia.
- Testar em celular real.
