---
id: ADR-20261130-painel-seguranca-minima
status: Aceito por delegação — aguarda ratificação
Situação hoje: "Vigente como decisão pendente de ratificação; aal2 implementado, papéis e ficha não confirmados no código."
risk: R3
owner: Juan
approved_at: 2026-11-30
expires_at:
linked_plan: docs/agents/tasks/PAINEL-001.task.yml a PAINEL-003.task.yml
critic_verdict: pending
critic_review: security-auditor e revisão independente em cada lote (PAINEL-001, PAINEL-002, PAINEL-003)
---

# Painel do operador: segundo fator, papéis e ficha de membro antes do beta

## Problem

O painel acessa dados de identidade e permite suspensões. O dono escolheu segundo fator, papéis e ficha de membro como mínimo antes do beta. Ver [entrada única](ADR-20261101-entrada-unica-por-codigo.md) e [textos legais](ADR-20261125-textos-legais-v3-e-termo-de-uso.md).

## Decision

### 1. Segundo fator obrigatório no painel (PAINEL-001)

- Fator TOTP (aplicativo autenticador) do Supabase Auth MFA. Nada de SMS.
- Toda rota do grupo `(admin)` e toda rota `/api/admin/*` exige sessão com `aal` = `aal2`. O
  resolvedor único do operador (`apps/web/lib/admin/operator.ts`) passa a checar o nível da sessão
  antes de consultar o papel; o layout e as Server Actions usam esse mesmo resolvedor.
- Operador sem fator cadastrado cai numa tela de cadastro do TOTP (QR e código manual); operador com
  fator e sessão `aal1` cai no desafio de seis dígitos. Nenhuma tela ou dado do painel aparece antes.
- No banco, `private.is_operator()` (o caminho de RLS) passa a exigir também
  `(auth.jwt() ->> 'aal') = 'aal2'`. Os RPCs chamados com `service_role` continuam protegidos pelo
  resolvedor do servidor, que é o único que os chama.
- Perda do aparelho: outro admin remove o fator pela tela de equipe (PAINEL-002), com registro em
  `operator_actions`. Se não houver outro admin, o dono remove pelo painel do Supabase.
- O membro comum não é afetado: segundo fator não é exigido fora do painel.

### 2. Três papéis (PAINEL-002)

`public.operators` ganha a coluna `role` (`admin`, `moderador`, `suporte`), não nula. Toda linha
ativa existente vira `admin` na migration. A matriz:

| Ação | admin | moderador | suporte |
|---|---|---|---|
| Fila de verificação e documento de identidade | sim | não | sim |
| Denúncias, suspensões e fila do Guia | sim | sim | não |
| Busca e ficha de membro | sim | sim | sim |
| Chegadas por cidade e registro das ações | sim | não | não |
| Equipe: conceder, trocar ou revogar papel; remover fator | sim | não | não |

- Um helper `private.operator_has_role(text[])` (lê `auth.uid()`, exige `aal2`) e a variante por id
  para os RPCs. Cada RPC sensível declara os papéis aceitos; a navegação mostra só o que o papel
  alcança e a rota recusa o resto com 403, sem depender do menu.
- Conceder e revogar papel passa a ser uma tela do admin, por e-mail de conta já existente; cada
  mudança grava `operator_actions` com motivo. Um admin não revoga a si mesmo nem rebaixa o último
  admin ativo.
- `promote_operator_by_email` continua só para o primeiro admin, pelo SQL do dono.

### 3. Busca e ficha de membro (PAINEL-003)

- Busca por e-mail exato (sem prefixo) ou por nome com pelo menos 3 letras; até 20 resultados.
- A ficha mostra: nome, cidade, data de entrada, estado da verificação e data da decisão, situação
  (ativo, suspenso com prazo, exclusão pedida com data da purga), quantidade de denúncias recebidas e
  feitas, quantidade de conteúdos por tipo, e o vínculo de família (papel titular ou dependente, nome
  e situação da outra conta).
- A ficha **não** mostra: CPF (não é guardado), documento (fica na fila de verificação), Força, OM,
  posto, CEP, coordenadas, conteúdo de conversas.
- Atalhos a partir da ficha, cada um sujeito ao papel: suspender (vai ao fluxo de suspensões),
  abrir a verificação, abrir as denúncias da conta.
- Toda abertura de ficha grava `operator_actions` (`member.view`, sem motivo obrigatório). Toda busca
  grava `member.search` sem o termo buscado, para não guardar e-mail digitado no registro.
- Leitura por RPC `security definer` com o papel conferido dentro, nunca por `service_role` direto na
  rota.

### O que não muda

Os fluxos de admissão, denúncia e suspensão continuam os mesmos; o painel continua no `apps/web`,
fora do app do membro (LANCAMENTO.md, Operação). Os outros sete blocos do pedido de 30/11 ficam
para depois do lançamento.

## Alternatives considered

Painel externo foi recusado por ampliar o acesso ao banco e não registrar ações. Passkey fica para reabertura.

## Risks

- Operador sem aparelho fica fora do painel até outro admin agir (mitigado pela remoção do fator).
- Coluna `role` mal migrada tira acesso de todos: a migration converte as linhas ativas em `admin` e o
  pgTAP prova isso.
- A ficha concentra dado pessoal: mitigado pela lista fechada de campos e pelo registro de leitura.

## Success metric

No beta, 100% das sessões do painel em `aal2`; suporte sem leitura de documento fora da fila; atendimento sem consulta direta ao banco.

## Reopen condition

Passkey estável no Supabase Auth; equipe maior que cinco operadores (motivo por leitura de ficha);
incidente de acesso indevido ao painel.

## Approval

Escolhas do dono em 30/11/2026 neste projeto: "Mínimo de segurança antes do beta" e "Sim, escrever
agora". Aceito por delegação (mandato de 02/11/2026); listado em `RATIFICACAO.md`.
