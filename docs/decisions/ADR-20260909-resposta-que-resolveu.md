---
id: ADR-20260909-resposta-que-resolveu
status: approved
Situação hoje: Vigente. D5 foi alterada pelo ADR-20260925-memoria-de-indicacoes em 25/09/2026 para permitir busca e ordenação. D4 foi trocada pela [decisão 0003](../decisoes/0003-util-na-resposta.md) em 26/12/2026: a resposta tem "Útil", só com o número.
risk: R3
owner: Juan
approved_at: 2026-09-09
expires_at:
linked_plan: docs/historico/superpowers/specs/2026-09-08-reconstrucao-visual-web-design.md
critic_verdict:
critic_review: Sem critico adversarial nesta rodada. A aprovacao registrada e escolha explicita do dono (Juan) na sessao de 09/09/2026 — ver a secao Approval.
---

# A conversa registra qual resposta resolveu, e não quantas curtidas ela teve

## Problem

A autora pode indicar a resposta que resolveu sem criar um sistema de curtidas.

## Decision

**Entra o marcador da resposta que resolveu. Não entram as curtidas.**

### D1 — Uma coluna, não uma tabela

`recommendation_requests` ganha `resolved_reply_id uuid null references
public.recommendation_replies (id) on delete set null`. É o complemento natural de
`resolved_by` e `resolved_at`, que já existem: o ciclo passa a registrar quem resolveu, quando,
e com qual resposta.

Uma tabela de "respostas que ajudaram" (N por pergunta) seria outra coisa — voto distribuído,
com contagem e disputa. Aqui é **uma** resposta por pergunta, escolhida por quem perguntou.

### D2 — Quem marca

**Só quem escreveu a pergunta**, e só ao resolver ou depois de resolver, sobre uma resposta
daquela mesma pergunta. A escrita valida no servidor que a resposta pertence ao pedido e que a
sessão é a autora. `on delete set null` faz a marca sumir junto com a resposta apagada.

Desmarcar é permitido: a autora troca a resposta marcada ou limpa o campo. Reabrir a pergunta
(`is_resolved` de volta a falso) limpa o marcador.

### D3 — Quem lê

A mesma autorização da pergunta: quem alcança a conversa vê a marca; quem não alcança não vê
nem a marca nem a resposta. A coluna e a policy que a lê entram na **mesma** migration.

### D4 — Curtidas ficam fora

Sem reação em resposta de recomendação nesta entrega. O motivo não é técnico: é que a mecânica
traz um conjunto próprio de perguntas — quem pode reagir, se a contagem é pública, se dá para
desfazer, se gera notificação para o autor, se entra na moderação — e nenhuma delas está
decidida. A prancha 15 fica com essa divergência declarada no lote RECON-033.

### D5 — O que a marca não é

Não é reputação, não é ranking, não é selo de perfil, não é contagem no perfil.
É um ponteiro dentro de uma conversa. Não aparece agregada no perfil de ninguém.

> **Alterada em 25/09/2026** pelo [ADR-20260925-memoria-de-indicacoes](ADR-20260925-memoria-de-indicacoes.md)
> (D2): a marca passa a alimentar busca e ordenação — resolvido primeiro, resposta marcada junto
> do pedido. Continua proibido virar reputação, ranking de pessoa, selo ou contagem no perfil.

## Proposed divergence from baseline

Sem votos, sem pontuação, sem reputação acumulada. O produto é comunidade de vizinhança, não
fórum com placar.

## Evidence and sources

- Prancha 15 e a leitura em `PRANCHAS-WEB-RESTANTES.md`,
  seção 15-web-conversa, com a conferência de colunas de 09/09/2026.
- `supabase/migrations/20260821000011_recommendation_reply_notify.sql` — origem de
  `resolved_by` e `resolved_at`.
- `supabase/migrations/20260802001100_recommendations.sql` — colunas de
  `recommendation_replies`.
- `supabase/migrations/20260821000006_promote_reply_to_guide.sql` — o que
  `recommendation_reply_promotions` realmente faz.

## Risks

- **Produto:** o marcador pode ser lido como endosso do Bivaque à indicação contida na resposta.
  A copy precisa manter isso como fala de quem perguntou.
- **Privacidade:** a marca é pública dentro do escopo da conversa; D3 amarra ao mesmo acesso.
- **Moderação:** resposta marcada e depois removida deixaria referência pendurada; `on delete
  set null` resolve.

## Success metric

A autora marca uma resposta, outra conta vê a marca na mesma conversa, uma terceira sem acesso
não vê nem a conversa; quem não é autor recebe negativa ao tentar marcar por chamada direta sem
interface. Provado por pgTAP positivo e negativo.

## Reopen condition

Se o produto decidir ter reação ou voto em resposta, D4 é reaberto — e provavelmente D1 junto,
porque as duas mecânicas convivem mal sem um modelo comum.

## Approval

Aprovado em 09/09/2026 pelo dono do produto (Juan). Diante da escolha entre construir as duas
mecânicas da prancha 15, nenhuma, ou apenas o marcador, ele escolheu **"Só Ajudou a resolver"**,
com as curtidas fora.

A forma técnica acima é a menor que cumpre essa escolha: uma coluna anulável ao lado de
`resolved_by` e `resolved_at`, escrita só pela autora da pergunta. Se essa forma divergir da
intenção — por exemplo, se a marca deveria ser de várias respostas — este ADR é reaberto antes
do RECON-035.

**Nenhum crítico adversarial revisou este ADR.** A revisão independente continua exigida sobre
o diff que o implementar.
