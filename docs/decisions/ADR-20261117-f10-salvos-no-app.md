# ADR-20261117 — F10: Salvos fica no app, com busca e remoção em todo tipo

- Status: Aceito por delegação — aguarda ratificação do dono (17/11/2026, lote RUN-186)

Situação hoje: Vigente como contrato de produto. A interface do app está em reconstrução.
- Decide sobre: `docs/LANCAMENTO.md` fase 6 e linha F10;
  [ADR-20261024-front-react-spa](ADR-20261024-front-react-spa.md) §8 (ordem da troca);
  [ADR-20261117-f10-conta-no-app](ADR-20261117-f10-conta-no-app.md) (a casca anterior)
- Escopo do lote: `/salvos`. `/configuracoes*` saiu no RUN-184; `/indicacoes/[id]` é do lote 3 do F09.

## Decisão

1. **Troca.** `/salvos` responde 307 para `/app/salvos`, com a query preservada pelo Next. A pasta
   `(shell)/salvos` e `lib/saves/saved-items.ts` saem com os testes deles; o redirect antigo
   `/recommendations?aba=saved` passa a levar a `/app/salvos` (antes ia a `/salvos?aba=indicacao`).
   Os links vivos (lateral da casca e Ajuda pública) apontam direto para o app, e `active-nav`
   deixa de citar `/salvos`: a lista de destinos secundários fica vazia porque o 307 roda antes da
   casca — nenhuma rota desta casca acende a si mesma por declarar-se secundária.
2. **Busca construída no app, filtrando o que a tela já carregou.** O campo filtra por título as
   quatro seções já carregadas, sem chamada nova às rotas de salvos. A seção com conteúdo e sem
   casamento sai de cena — menos a de anúncios, que mantém o controle Desapegos/Imóveis e mostra
   ali o vazio da busca ("Nenhum anúncio salvo corresponde à busca.", ou "Nenhum imóvel…" no
   segmento de imóveis). Esconder o controle obrigaria a apagar a busca para chegar ao imóvel
   procurado. Nenhuma rota de API nova e nenhum parâmetro de busca no servidor.
3. **Remover em todo tipo, pelas rotas que já existem.** Guia (`DELETE /api/app/guia/:id/salvo`),
   pergunta (`DELETE /api/app/perguntas/:id/salvo`) e publicação
   (`PUT /api/app/grupos/publicacoes/:id/acoes`, `acao=salvar`, `valor=false`) ganham o gesto na
   tela; o anúncio continua pelo marcador do cartão. A linha sai na hora e **volta** com o motivo do
   servidor se o dessalvar falhar — remoção otimista nunca some em silêncio. A volta é do item, não
   da lista: remoção e reposição são atualizações funcionais sobre a lista do momento, então duas
   remoções na mesma seção não desfazem uma à outra, e a volta de um anúncio não cai na lista do
   segmento seguinte se a pessoa trocou de segmento enquanto a chamada corria. Enquanto a gravação
   está pendente, o id sai de qualquer releitura daquela seção — o banco ainda pode devolvê-lo — e o
   sucesso da gravação tira o item também da lista que chegou no meio da chamada.
4. **Divergência registrada: abas por tipo e `?aba=` (item 2.3.6).** A tela web tinha cinco abas
   (Tudo/Indicações/Guia/Mercado/Imóveis) e lia `?aba=` da URL. O app organiza por **seções**, que
   é o desenho aprovado, e o lote não constrói abas nem `?aba=`: o redirect legado vai a
   `/app/salvos` puro, sem escolher aba, e a perda está declarada aqui. A indicação salva (o
   "seguir respostas" de uma pergunta) aparece na seção de perguntas do Salvos do app, que lê
   `recommendation_saves` por `/api/app/perguntas/salvas`; o que se perde é só o atalho de abrir a
   tela já filtrada num tipo. (Correção do coordenador em 17/11: a primeira redação deste item dizia
   que a indicação salva ficava sem tela, o que não é verdade.)
5. **Divergência registrada: item indisponível (item 2.3.9).** A web mostrava "Conteúdo
   indisponível" para o salvamento que a RLS já não devolvia, sem título nem destino. As seções do
   app listam o que a API devolve: quem perdeu acesso ao conteúdo — anúncio pausado, referência fora
   da fila aprovada, pedido retirado — simplesmente não o vê mais, e não há cartão fantasma. É
   coerente com a RLS ser a fronteira e com o desenho por seções: nada do que foi retirado vira
   snapshot na tela.
