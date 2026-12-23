---
id: ADR-20260925-memoria-de-indicacoes
status: accepted
risk: R3
owner: Juan
approved_at: 2026-09-25
accepted_at: 2026-09-25
expires_at:
linked_plan:
critic_verdict: pending
critic_review: Decisões do dono na sessão de 25/09/2026. Revisão independente ainda não rodou.
---

Situação hoje: Vigente. A API atual consulta `list_indications`; os caminhos de interface antigos não comprovam a jornada atual.

# Indicações com memória: o pedido não some dez minutos depois

## Problem

Pedidos de indicação e respostas precisam permanecer encontráveis.

## Decision

Decisões do dono em 25/09/2026, respondendo às perguntas da sessão:

- **D1 — Saúde sem trava e sem aviso.** A constraint `recommendation_health_needs_group` sai. O
  pedido de saúde pode ir para a cidade ou para um grupo, à escolha de quem pede. O dono recusou
  a trava ("retirar trava") e depois também o aviso ("retire também o aviso"). Mesma linha do
  ADR-20260925-endereco-por-escolha: o que se publica é escolha de quem publica.
- **D2 — A marca de resolvido alimenta busca e ordenação.** Altera a D5 do
  ADR-20260909-resposta-que-resolveu, que dizia que a marca "não é insumo de busca ou de
  recomendação". Agora ela é: na busca, o pedido resolvido vem antes do não resolvido, e a
  resposta marcada aparece junto do pedido. **Continua proibido** virar reputação, ranking de
  pessoa, selo ou contagem no perfil de alguém.
- **D3 — Nomes.** O que se pergunta à comunidade se chama **Indicações** (rota `/indicacoes`).
  O pedido de orçamento a um prestador (`/pedidos`) passa a se chamar **Orçamentos** na tela; a
  rota não muda.
- **D4 — O filtro comercial já tinha saído.** A pergunta de retirar o filtro de palavras
  (telefone, WhatsApp, preço) foi aprovada, mas o levantamento mostrou que ele já saíra do banco
  em 20260814070858. Nada a fazer.

Consequências técnicas, na migration `20260926004501_memoria_de_indicacoes`:

- O pedido cabe numa frase: o detalhe (`body`) passa a aceitar vazio; o teto de 2000 continua.
- `public.list_indications(localidade, busca, categoria, resolvido, limite, deslocamento)`:
  **SECURITY INVOKER**. Quem chama só alcança o que as policies de SELECT já deixam ler. Não há
  acesso novo. Sem busca, a lista vai por data. Com busca, o texto vira termos sem acento e sem
  palavras de pergunta ("alguém indica", "procuro"). A busca olha o pedido e as respostas, e
  ordena por termos casados, depois o resolvido, depois o mais novo. Um termo que só aparece em
  resposta conta quando cobre pelo menos metade da busca.
- Configuração de busca `public.bivaque_pt`: português com `unaccent`, extensão instalada no
  schema `extensions`.

Na decisão da segunda rodada, Indicações ficam na Comunidade; “Pedir uma indicação” abre `/community?vista=indicacoes&pedir=1` com a caixa focada, inclusive para quem ainda não tem comunidade, abaixo do convite para entrar. A caixa também mostra “No Guia da cidade”.

Na busca do topo, Indicações é o primeiro grupo, com a resposta que resolveu no trecho; “Ver todos” leva o termo à caixa de pedir. Os rótulos são “Ajudou a resolver”, “Resolvida pela autora” e “Remover marca”.

A moderação fica no menu de mais opções, com nome acessível por item; o menu não mostra “Ocultar” ou “Denunciar” quando a respectiva ação não existe.

`/indicacoes/[id]` é o endereço único do pedido; notificação, salvos, denúncia, origem no Guia, Início e compartilhamento apontam para ele.

A busca respeita a autorização de leitura e recusa acesso anônimo. A contagem de indicações por pessoa ou lugar fica para depois, conforme o ADR-20260921 de curadoria do Guia.

Links antigos de `/recommendations` devem continuar redirecionando enquanto houver notificações ou favoritos que apontem para eles.

Em `/recommendations`, `?focus=<id>` vai ao pedido, `?aba=request` à caixa de pedir, `?aba=saved` aos salvos e os demais casos à vista Indicações. `/indicacoes` também redireciona.

## Approval

Dono (Juan), sessão de 25/09/2026. Respostas: "Retirar tudo", "Pode alimentar a busca",
"Indicações + Orçamentos", "retirar trava", "retire também o aviso".
