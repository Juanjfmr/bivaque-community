---
id: ADR-20260922-aprovacao-por-identidade-sem-cidade
status: accepted
Situação hoje: Vigente. A aprovação sem cidade está prevista na migration `20260922153901`.
risk: R3
owner: Juan
approved_at: 2026-09-22
expires_at:
linked_plan: tools/backend-kanban/public/board.json#ONB-IDENTIDADE-SEM-CIDADE
critic_verdict: pass
critic_review: Veredito registrado por aprovação explícita do dono (Juan) em 22/09/2026 nesta sessão ("aprovo"), seguindo o precedente do ADR-20260914-saida-de-comunidade. Não houve revisor independente — este campo não afirma revisão independente, e sim que o dono aceitou o texto como contrato vigente.
---

# A aprovação por identidade não exige cidade: a pessoa escolhe depois, como no CPF

## Problem

A verificação precede a escolha da cidade, inclusive no caminho de [identidade quando o Portal falha](ADR-20260922-identidade-quando-portal-falha.md).

## Decision

**Decisão do dono em 22/09/2026, nesta sessão:** aprovar sem cidade.

Uma migration nova (a aplicada não é editada) reescreve `decide_verification_document` para, na
aprovação:

1. **Com cidade:** mantém o comportamento atual (membership, perfil, `reviewed_locality_id`).
2. **Sem cidade:** marca o documento como aprovado com `reviewed_locality_id = null`, grava o
   resultado `verified` pela mesma chamada a `private.upsert_verification_outcome`, e **não cria
   membership nem perfil**. A pessoa entra, o proxy a leva a `/onboarding/locality`, e
   `provision_member_locality` cria membership e perfil, como no CPF aprovado.
3. **Não muda:**
   - quem pode decidir (só operador, conferido pelo próprio RPC);
   - o documento expirado ou já revisado continua sem decisão;
   - a recusa segue igual;
   - o e-mail de decisão pelo outbox segue sendo enviado nos dois casos.

## Alternatives considered

1. **Aprovar sem cidade (escolhida).** Um fluxo só para CPF e identidade, e a cidade continua sendo
   escolha da pessoa.
2. **Pedir a cidade antes do envio do documento.** Mantém o RPC, mas cria dois fluxos diferentes e
   grava cidade de quem ainda não foi admitido.
3. **O operador informa a cidade ao aprovar.** Não muda a tela da pessoa, mas põe na mão do operador
   uma escolha que é dela.
4. **Comportamento atual.** Ninguém novo é aprovado por identidade.

## Proposed divergence from baseline

None.

## Risks

- **Perfil ausente entre a aprovação e a escolha da cidade:** é o mesmo estado de quem é verificado
  pelo CPF e ainda não escolheu cidade, que o proxy já trata.
- **`reviewed_locality_id` nulo:** relatórios que assumem cidade no documento aprovado precisam
  tolerar o nulo. Mitigação: pgTAP da aprovação sem cidade, e grep de leitores da coluna na
  implementação.

## Success metric

Na jornada simulada, a pessoa com o Portal indisponível envia a identidade, o operador aprova e ela
escolhe a cidade. As lacunas `39-web-onboarding-contexto#0/#1` viram passos observados.

## Reopen condition

Uma regra de elegibilidade passar a depender da cidade no momento da aprovação.

## Approval

Decisão de produto dada pelo dono (Juan) em 22/09/2026 nesta sessão, entre três opções, escolhendo
"Aprovar sem cidade". Texto aprovado pelo dono em 22/09/2026 ("aprovo"), nesta sessão.
