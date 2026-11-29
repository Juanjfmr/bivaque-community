---
id: ADR-20261122-entrada-enxuta
status: Aceito
risk: R3
owner: Juan
approved_at: 2026-11-22 (dono, 03h43 UTC, "pode ser", na thread do projeto)
expires_at:
linked_plan: docs/agents/tasks/ENTRA-001.task.yml
supersedes_in_part: ADR-20261101-entrada-unica-por-codigo (telas da entrada; o mecanismo de autenticação continua) e ADR-20261102-progresso-da-entrada (só a regra de que rascunho de outra versão não é migrado: a leitura passa a mapear v2→v3; a escrita continua recusando versão diferente)
critic_verdict: pendente — revisão às cegas pelas capturas no fechamento do lote
critic_review: >
  25/11 security-auditor (R3 do plano): PASS com condições, todas incorporadas ao
  contrato ENTRA-001 (nome digitado, caminhos estreitos, verificação só visual, fontes
  de cidade, testes de negação, aceite antes dos três caminhos, 307 com destino fixo,
  marcador v2 sem migration). 26/11 revisão às cegas do plano (DeepSeek):
  FAIL com 5 bloqueios e 5 achados, todos resolvidos no contrato sem decisão de
  arquitetura nova (docs/agents/reviews/2026-11-25-veredito-cego-entra-001.md).
---

# Entrada enxuta: quatro passos e o resto na Início

## Problema

Em 22/11 o dono fez o cadastro inteiro no app local e achou a entrada longa demais. Hoje ela passa por porta, e-mail, código, aceite, CPF, nome, cidade, verificação, prévia da cidade, interesses, combinado e avisos, além dos passos de negócio (`negocio`, `negocio-formulario`, `negocio-interesse`). A régua (Nextdoor, Mobbin: onboarding `68adea93-572d-468c-b5ce-ec9663370485` e "entrar num grupo" `88ee2616-ba57-4ea9-a45f-5944cfeb116d`) chega ao conteúdo em poucos passos e deixa o resto para depois.

## Decisão

A entrada passa a ter quatro passos visíveis. O mecanismo do ADR-20261101 continua: Google, Apple ou código no e-mail, sem senha.

1. **Conta.** E-mail e código em 6 caixas, com autoavanço e colar. O aceite do termo e do código de conduta vira uma linha acima do botão de continuar, com os links. Não tem tela própria. O aceite continua sendo registrado com as versões vigentes (`consent_acceptances`), do mesmo jeito.
2. **Vínculo.** CPF e uma tela única de verificação animada: cada conferência ganha ✓ quando termina. O resultado (aprovado, em análise ou documento) aparece na mesma tela. O fluxo do servidor, a consulta ao Portal e o tratamento do CPF não mudam, só a interface.
3. **Cidade.** A cidade vem sugerida quando há convite ou retomada; no cadastro orgânico é busca. Junto, o momento (chegando, morando, saindo), que o provisionamento exige.
4. **Grupos.** Passo opcional, com "Pular". Um carrossel só com grupos públicos da cidade escolhida. "Entrar" vira ✓ com a ação otimista comum do NAV-001 e grava participação de verdade (BUGCID-001).

Saem da entrada e viram o cartão **"Comece no Bivaque: N de 5"** na Início: foto, família, meu negócio, avisos e mais grupos. Isso inclui os passos de negócio e os avisos. A prévia da cidade deixa de existir como tela. O combinado continua registrado (entry_commitments) junto do aceite do passo Conta, que reusa os textos legais v3 (#341). Cada item do cartão leva à tela que já existe ou abre uma Folha. O cartão some quando os 5 estão feitos ou quando a pessoa o dispensa.

Movimento, pelo ANIMATION.md:
- barra de progresso contínua;
- troca de passo deslizando no mesmo eixo;
- o botão vira ✓ por morph;
- comemoração discreta no fim;
- com movimento reduzido, só opacidade.

Os endereços `/app/entrar/<estado>` dos passos que saem continuam respondendo com 307 para o passo equivalente ou para a Início, sem ciclo.

## Consequências

- A pessoa chega à Início depois de conta, vínculo e cidade. Grupos é opcional.
- O combinado (código de conduta) deixa de ser passo. Ele é aceito na linha do passo Conta, com a mesma versão registrada. Nenhum aceite muda de conteúdo.
- O progresso salvo da entrada (ADR-20261102) muda de versão. Quem estava no meio retoma no passo equivalente do fluxo novo, nunca do zero.
- As telas de estado que já existem (análise, documento, consulta indisponível, convite indisponível, conta apagada, retomar) continuam e entram na regressão.

## Alternativas

- **Só cortar passos, sem o cartão na Início.** Recusada: foto, família e negócio sumiriam sem caminho de volta.
- **Manter os passos e acelerar o movimento.** Recusada: o problema é a quantidade de passos, não a velocidade.
