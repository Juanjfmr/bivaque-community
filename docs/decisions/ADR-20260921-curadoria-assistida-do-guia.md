---
id: ADR-20260921-curadoria-assistida-do-guia
status: approved
Situação hoje: Vigente como decisão aprovada, com job incompleto. A curadoria por IA está fora do lançamento em [Lançamento](../LANCAMENTO.md).
risk: R3
owner: Juan
approved_at: 2026-09-21
expires_at:
linked_plan: docs/historico/superpowers/specs/2026-09-20-resposta-candidata-guia-design.md
critic_verdict:
critic_review: Sem critico adversarial nesta rodada. A aprovacao registrada e escolha explicita do dono (Juan) na sessao de 21/09/2026 — ver a secao Approval.
---

# O Guia se alimenta por um job, nao pela mao de quem respondeu

## Problem

A curadoria deve preservar a conversa do membro e evitar duplicação na fila. A curadoria é humana: nada é publicado automaticamente.

## Decision

**1. O fluxo voltado ao membro nao sera construido.** Pergunta, resposta, fim. Sem etiqueta
`Ainda nao esta no Guia`, sem candidata vinculada a resposta, sem cota exposta e sem tela de
"minhas sugestoes". O membro nunca precisa pensar em curadoria.

**2. O Guia continua alimentado pelos dois caminhos que ja existem.** Sugestao deliberada em
`/guide/sugerir` (prancha 12/61, ja construida, chama `suggest_guide_entry`), e promocao de uma
resposta boa pelo operador via `promote_reply_to_guide_entry`. A execução de `promote_reply_to_guide_entry` é restrita a `service_role`.

**3. Entra um job agendado que prepara a fila.** A migration prepara o payload; o despacho para extracao e o enfileiramento automatico permanecem pendentes. O job segue o padrao estabelecido no
repositorio — `pg_cron` manda, o banco prepara as linhas devidas e entrega ao endpoint interno
do Next por `pg_net`, a aplicacao e dona do adaptador. O job:

- le respostas com sinal de qualidade, comecando por `recommendation_requests.resolved_reply_id`;
- extrai nome e categoria do lugar;
- deduplica contra o Guia daquela localidade **antes** de escrever;
- grava `pending` com `source = 'ai'`, `confidence` e `source_reply_id`.

**4. A religacao sai de graca.** `arrival_guide_entries.source_reply_id` ja existe e ja e o que
move o `Ver no Guia`. Quando o operador aprova, a resposta que originou a candidata passa a
exibir o vinculo sozinha, sem uma linha de interface nova e sem acao do membro.

**5. A migration acompanha duas coisas.** O agendamento do `pg_cron` e um **indice unico
parcial** em `source_reply_id`, para impedir que job e promocao manual gravem duas
entradas para a mesma resposta.

**6. O job envia o minimo.** Manda o corpo da resposta, que e o que a extracao usa, e **nao
manda `author_id`**. Nao por sigilo — o corpo ja e visivel a todo membro verificado da cidade —
mas porque nao ha razao para enviar identidade junto de um trabalho que nao a usa.

**7. Limites contra fila de maquina.** Teto por localidade por execucao e piso de `confidence`
abaixo do qual nada entra na fila. A pressao de fila saiu do membro e nao pode voltar pela
maquina em escala maior.

**8. A tela do operador e desenhada contra o carimbo.** O texto original da resposta aparece ao
lado da candidata — sem ele o operador nao julga sentimento, e "nao usem a Transmuda" vira
entrada no Guia. Recusar tem de ser tao barato quanto aprovar, e a fila amostra itens ja
conhecidos como ruins para medir se a revisao continua acontecendo de fato.

## Alternatives considered

**Coluna de vinculo na resposta.** `recommendation_replies` ganharia `guide_entry_id`.
Recusada: apontaria para uma linha `pending` que o membro nao pode ler, entao a interface teria
de inferir o estado a partir de uma FK que nao resolve — e ilegivel tambem significa excluida ou
de outra localidade.

**Tabela de vinculo resposta-candidata.** Resolve a forma do dado e a cardinalidade, mas mantem
a maquinaria de curadoria no caminho do membro e faz a fila crescer com o volume de conversa.
Foi a recomendacao do contrato funcional; e recusada aqui por produto, nao por tecnica.

**Escrever `source_reply_id` no momento da sugestao.** Recusada por cardinalidade:
`source_reply_id` e uma coluna unica na entrada, entao uma entrada credita no maximo uma
resposta. A relacao real e muitas respostas para um lugar.

## Proposed divergence from baseline

O painel 2 da prancha 80 e o fluxo da nota de 20/09 não serão construídos. A prancha diverge do rótulo `Ajudou a resolver` do ADR-20260909. A prancha 80 e a nota `MOBBIN-INDICACOES-2026-09-20.md` precisam registrar essa divergência em vez de continuar prometendo o fluxo. A divergência entre a prancha e a implementação foi resolvida em favor deste ADR; não há rótulo concorrente nem pendência a decidir.

## Risks

- **Carimbo.** Fila pre-aprovada com IA que acerta quase sempre faz o operador parar de ler, e
  "a aprovacao e humana" vira verdade no papel e falsa na pratica. Mitigado pelo desenho da
  tela e pela amostragem da decisao 8.
- **Falso positivo de sentimento.** Recomendacao negativa virando entrada. Mitigado pelo texto
  original ao lado da candidata.
- **Fila de maquina.** Mitigado pelo teto por localidade e pelo piso de confianca.
- **Operador global.** A carga continua concentrada. Operador por localidade fica registrado
  como decisao futura propria, nao resolvida aqui.

## Success metric

Proporcao de itens da fila aprovados sem edicao, e proporcao de recusados. Se a recusa tender a
zero, a revisao virou carimbo e a decisao 8 falhou. Tambem: numero de candidatas duplicadas que
chegam a fila, que deve tender a zero se a deduplicacao estiver antes dela.

## Reopen condition

Reabrir se o uso mostrar que o leitor sente falta de saber que um lugar esta a caminho do Guia,
ou se a recusa na fila tender a zero de forma sustentada. Reabrir tambem quando operador por
localidade for decidido, porque muda quem ve qual fila.

## Approval

Aprovado em 21/09/2026 pelo dono do produto (Juan), na sessao em que a alternativa voltada ao
membro foi construida, criticada e descartada por ele. A formulacao "para o usuario, um pergunta
o outro responde e fim; para o sistema, um job com IA le, cura e entrega pre-aprovado ao
operador" e dele.

Registrado tambem por ele que o conteudo de uma resposta **nao e sigiloso** — ja e visivel a
todo membro verificado da cidade — e que passar esse texto por um modelo nao e problema de
privacidade. A classificacao R3 desta decisao vem da regra operavel da `RISK_MATRIX.md`, que
torna R3 qualquer mudanca que toque `supabase/migrations`, nao de sensibilidade do dado.
