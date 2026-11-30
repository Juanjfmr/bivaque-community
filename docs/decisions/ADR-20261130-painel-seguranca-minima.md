---
id: ADR-20261130-painel-seguranca-minima
status: Aceito por delegação — aguarda ratificação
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

Em 30/11/2026 o dono pediu um painel de gestão do Bivaque. O mapa feito sobre a `main` (`8801ac8`)
mostrou que o painel do operador em `apps/web/app/(admin)` já fecha os três ciclos que o
`docs/LANCAMENTO.md` exige (verificação manual, denúncia, suspensão), com registro das ações em
`public.operator_actions`. Três lacunas pesam antes de membros reais entrarem no beta:

1. **Sem segundo fator.** Quem entra no painel vê documentos de identidade e suspende contas. A
   entrada do Bivaque é por Google, Apple ou código no e-mail (ADR-20261101); quem toma a caixa de
   e-mail de um operador toma o painel inteiro.
2. **Um papel só.** `public.operators` concede tudo a todos: quem só deveria atender suporte também
   vê documentos e suspende. O papel só é dado direto no banco (`private.promote_operator_by_email`).
3. **Sem busca nem ficha de membro.** O suporte (canal bivaque.suporte@gmail.com, ADR-20261125) não
   tem como achar a conta de quem escreveu, ver em que situação ela está e agir.

O dono escolheu, no card de 30/11, "Mínimo de segurança antes do beta": estes três itens agora;
visão geral, módulos, conteúdo, cidades, métricas e comunicação depois do lançamento.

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

1. **Manter como está** (um papel, sem segundo fator). Zero custo, mas o painel expõe documentos de
   identidade a quem tomar uma caixa de e-mail.
2. **Segundo fator só, sem papéis.** Fecha o maior risco, mas suporte e moderação continuam vendo
   documentos sem precisar.
3. **Ferramenta externa** (Supabase Studio ou um construtor de painel). Dá busca de graça, mas entrega
   acesso amplo ao banco a quem atende suporte e não registra em `operator_actions`.
4. **Chave de acesso (passkey/WebAuthn) em vez de TOTP.** Mais forte contra phishing, mas o Supabase
   Auth não oferece WebAuthn como fator estável; volta como reabertura.

Escolhida: segundo fator, três papéis e ficha, no próprio painel.

## Market or reference baseline

Painéis internos de produtos com dado de identidade exigem segundo fator e menor privilégio por
papel, e registram leitura de dado pessoal (LGPD art. 37 e 46: registro das operações e medidas de
segurança). O Supabase Auth oferece TOTP com nível `aal2` no JWT para RLS.

## Proposed divergence from baseline

Registrar leitura de ficha (`member.view`) sem pedir motivo. O padrão mais rígido pede justificativa
a cada leitura; no beta, com equipe pequena, o registro basta e o motivo vira reabertura.

## Evidence and sources

- `apps/web/app/(admin)/*`, `apps/web/lib/admin/operator.ts` (resolvedor único).
- `supabase/migrations/20260806040949_operator_authorization.sql` (`operators`, `private.is_operator`).
- `supabase/migrations/20261107043609_operator_admissions_audit.sql` (`operator_actions`).
- `supabase/config.toml` sem seção `[auth.mfa]` na `main` de 30/11.
- Escolha do dono no card de 30/11/2026: "Mínimo de segurança antes do beta".

## Benefits

Fecha a tomada do painel por e-mail, reduz quem vê documento de identidade e destrava o suporte do
beta sem acesso direto ao banco.

## Risks

- Operador sem aparelho fica fora do painel até outro admin agir (mitigado pela remoção do fator).
- Coluna `role` mal migrada tira acesso de todos: a migration converte as linhas ativas em `admin` e o
  pgTAP prova isso.
- A ficha concentra dado pessoal: mitigado pela lista fechada de campos e pelo registro de leitura.

## Reversal cost

Baixo. A coluna `role` e o helper novo saem por migration; o segundo fator se desliga no resolvedor.
Nenhum dado de membro muda.

## Success metric

No beta, 100% das sessões do painel em `aal2`; nenhum operador `suporte` com leitura de documento
fora da fila; todo atendimento de suporte resolvido sem consulta direta ao banco.

## Reopen condition

Passkey estável no Supabase Auth; equipe maior que cinco operadores (motivo por leitura de ficha);
incidente de acesso indevido ao painel.

## Approval

Escolhas do dono em 30/11/2026 neste projeto: "Mínimo de segurança antes do beta" e "Sim, escrever
agora". Aceito por delegação (mandato de 02/11/2026); listado em `RATIFICACAO.md`.
