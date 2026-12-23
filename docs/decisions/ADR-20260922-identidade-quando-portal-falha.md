---
id: ADR-20260922-identidade-quando-portal-falha
status: accepted
Situação hoje: Vigente. O estado e o envio de documento existem; a ligação da ação na interface atual não foi confirmada.
risk: R3
owner: Juan
approved_at: 2026-09-22
expires_at:
linked_plan: tools/backend-kanban/public/board.json#ONB-CPF-SEM-SAIDA
critic_verdict: pass
critic_review: Veredito registrado por aprovação explícita do dono (Juan) em 22/09/2026 nesta sessão ("aprovado"), seguindo o precedente do ADR-20260914-saida-de-comunidade. Não houve revisor independente — este campo não afirma revisão independente, e sim que o dono aceitou o texto como contrato vigente.
---

# Quando o Portal falha, a identidade é oferecida na hora

## Problem

A falha do Portal não deve impedir a entrada por documento.

## Decision

**Decisão do dono em 22/09/2026, nesta sessão:** oferecer a identidade na hora.

1. **A tela oferece a saída.** No resultado `temporary_error`, a mensagem de instabilidade
   continua, e abaixo dela aparece a ação **"Enviar identidade agora"**, que leva a
   `/onboarding/documento`. O texto deixa claro que a análise por identidade é mais lenta que o
   CPF.
2. **O estado passa a existir também sem a chave.** O ramo de chave ausente grava `temporary_error`
   por `upsert_verification_outcome`, o mesmo RPC que o ramo de falha real do Portal já usa. Assim a
   página de documento, que já aceita `temporary_error`, abre nos dois casos. A mensagem ao
   usuário e o `errorCode` continuam os mesmos.
3. **Não muda:**
   - o CPF continua sendo o primeiro caminho;
   - o limite de três tentativas por hora (`consume_verification_attempt`) e a resposta genérica
     anti-enumeração continuam iguais;
   - nenhum dado do Portal, CPF ou motivo técnico chega ao navegador;
   - o envio da identidade continua sendo um arquivo único e completo, e a análise segue na fila do
     operador em `/admissions`.

## Alternatives considered

1. **Oferecer a identidade na hora (escolhida).** Ninguém fica travado, e o texto da tela passa a
   dizer a verdade.
2. **Liberar só depois de duas tentativas com erro.** Poupa a fila em quedas curtas, mas a pessoa
   espera sem saber se vai resolver, e o contador de tentativas passaria a decidir produto.
3. **Esperar o Portal voltar, tirando a promessa da tela.** Mais simples, mas trava toda entrada
   enquanto a queda durar e contradiz a decisão de 07/09.
4. **Comportamento atual.** Promete uma alternativa que não abre.

## Proposed divergence from baseline

None.

## Risks

- **Fila do operador:** uma queda longa do Portal manda todo mundo para a análise manual. Mitigação:
  a fila já mostra "Falha temporária", e "Reprocessar verificação" existe para reprocessar pelo CPF
  quando o Portal voltar.
- **Enumeração:** oferecer a identidade não revela nada sobre o CPF, porque a oferta vale para
  qualquer `temporary_error`, e a resposta ao navegador não muda.
- **Gravar sem chave:** um ambiente mal configurado passa a produzir `temporary_error` gravados.
  Isso é desejável, porque o operador passa a enxergar a pessoa, mas precisa estar no runbook de
  deploy.

## Success metric

Com o Portal indisponível, quem tenta o CPF chega a `/onboarding/documento` com um clique, e a
solicitação aparece na fila de `/admissions`. As lacunas `39-web-onboarding-contexto#0/#1` da
jornada simulada viram passos observados.

## Reopen condition

A fila de análise manual crescer além da capacidade da operação durante quedas do Portal, ou o
Portal passar a oferecer um modo degradado que torne a espera curta e previsível.

## Approval

Decisão de produto dada pelo dono (Juan) em 22/09/2026 nesta sessão, entre três opções, escolhendo
"Oferecer identidade na hora". Texto aprovado pelo dono em 22/09/2026 ("aprovado"), nesta sessão.
A revisão crítica independente ainda não rodou.
