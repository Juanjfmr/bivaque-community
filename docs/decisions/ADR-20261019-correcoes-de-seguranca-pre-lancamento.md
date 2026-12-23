---
id: ADR-20261019-correcoes-de-seguranca-pre-lancamento
status: accepted
risk: R3
owner: Juan
approved_at: 2026-10-19
expires_at:
linked_plan: docs/historico/agents/LOTE-SEGURANCA-2026-10-19.md
critic_verdict: PASS
critic_review: Os defeitos vêm da auditoria de aderência independente (Codex gpt-6.1-sol, docs/historico/AUDITORIA_ADERENCIA_2026-10-19.md). H1, H2 e H3 foram reconferidos no código por outra sessão (Claude Opus). Este ADR não cria fronteira nova; restaura a que os ADRs e as telas já prometem.
---

Situação hoje: Vigente. As garantias permanecem obrigatórias; a ausência de resíduo em todos os buckets não foi confirmada nesta revisão.

# Correções de segurança antes de abrir o Bivaque

## Problem

Cinco falhas de privacidade exigem proteção no banco ou no servidor.

## Decision

O dono autorizou em 19/10/2026 o lote de correções. As cinco regras a seguir valem e precisam ter teste
negativo:

1. **Conteúdo removido não é legível por ninguém além de quem a moderação permitir**, nem pela API direta.
   Isso vale para publicação, comentário e comentário de publicação removida.
2. **O telefone da ficha só é legível quando `contact_is_public` é verdadeiro**, ou pelo próprio dono e pela
   operação autorizada. A proteção fica no banco: grant por coluna, view ou RPC; a interface sozinha não basta.
3. **Purga sem resíduo:** a exclusão da conta só termina depois de confirmar que não sobrou objeto pessoal
   nos buckets.
4. **Nenhuma foto é gravada com metadados de localização.** A limpeza acontece no servidor, e a do aparelho é
   só cortesia. Ação privilegiada reconfere a mesma autorização que a policy do Storage exigiria.
5. **Na dúvida, não envia:** se não der para saber a preferência ou o opt-out, o aviso fica na fila com
   erro e não sai.

**Exceção, decidida pelo dono em 19/10/2026: PDF do documento de identidade.** É aceito e guardado
exatamente como chegou, byte a byte, sem limpar metadados. É assim que o governo entrega a CIN e a CNH
digital, e esses arquivos são assinados digitalmente: regravar o PDF quebraria a assinatura que prova a
autenticidade. PDF emitido pelo governo não carrega a localização do aparelho, só a operação vê o arquivo
na admissão, e ele tem prazo de descarte. Fotos (JPEG, PNG e WebP), inclusive de documento, continuam
limpas pela regra 4.

Fora deste ADR: a exposição da afiliação (Força e OM, `BLOCK-AFFILIATION`), que é uma decisão de produto e
jurídica pendente com o dono.

## Alternatives considered

Correção apenas na interface foi recusada porque a API direta continuaria expondo dados.

## Risks

Mudanças de grant ou policy exigem pgTAP, testes unitários e E2E das telas afetadas.

## Reopen condition

Se uma regra impedir uma jornada aprovada, a jornada é revista com o dono, e a regra não é afrouxada sem novo
ADR.
