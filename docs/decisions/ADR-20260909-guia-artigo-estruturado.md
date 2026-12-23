---
id: ADR-20260909-guia-artigo-estruturado
status: approved
Situação hoje: Vigente. O modelo de artigo e correção consta em `supabase/migrations/20260910202110_guide_article.sql`.
risk: R3
owner: Juan
approved_at: 2026-09-09
expires_at:
linked_plan: docs/historico/superpowers/specs/2026-09-08-reconstrucao-visual-web-design.md
critic_verdict:
critic_review: Sem critico adversarial nesta rodada. A aprovacao registrada e autorizacao humana explicita do dono (Juan) na sessao de 09/09/2026 — ver a secao Approval.
---

# O Guia tem artigo, e o artigo tem origem

## Problem

O artigo precisa de seções, origem protegida e correção pela curadoria.

## Decision

### D1 — Artigo é uma entidade, o diretório continua sendo outra

`guide_articles` (localidade, categoria, slug, título, subtítulo, imagem de capa, resumo,
autoria de curadoria, `reviewed_at`, `status`) e `guide_article_sections` (artigo, ordem,
âncora, título, corpo). O índice "Neste guia" é gerado das seções — não é um campo separado que
pode divergir do corpo.

`arrival_guide_entries` **permanece** como está e continua sustentando a descoberta por
categoria da prancha 12. Um artigo pode referenciar entradas do diretório; não as substitui.

### D2 — Corpo em seções, não em HTML livre

Cada seção guarda texto simples com formatação mínima. Não guardamos HTML enviado por curadoria:
HTML livre em conteúdo lido por membros é superfície de injeção, e o repositório já mantém
varredura de conteúdo proibido sobre texto de membro.

### D3 — Origem

`source_reply_id` liga o artigo à resposta de recomendação que o originou. A tela mostra o
cartão **quando o dado existe** e o botão "Ver conversa" leva ao destino autorizado. Quando o
leitor não tem acesso àquela conversa, o cartão mostra a origem sem link — nunca vaza título,
autor ou conteúdo da conversa fechada.

### D4 — Versão e correção

`guide_article_revisions` guarda a versão publicada anterior a cada mudança aprovada.
`guide_correction_requests` (artigo, seção opcional, solicitante, descrição, referência
opcional, situação `received → in_review → applied | rejected`, decisão e justificativa).

**Enviar sugestão não publica nada.** A curadoria aplica ou rejeita com justificativa, a
publicação invalida o cache do artigo, e o solicitante recebe retorno pelo mecanismo de
notificação — só a informação permitida.

### D5 — IA não escreve o Guia

O conteúdo é curado e persistido. Nada de gerar texto a cada render; nada de IA aprovando
correção. Erro de fornecedor de IA não bloqueia curadoria humana nem vira conteúdo aprovado —
é o que a §4.5 R39 diz, e o que
[`ADR-20260815-guia-curadoria-ia`](ADR-20260815-guia-curadoria-ia.md) propôs sem aprovação.

## Proposed divergence from baseline

Não há edição aberta por membro. A sugestão vira protocolo para a curadoria; só a curadoria
publica.

## Evidence and sources

- Leitura da prancha 25 em `PRANCHAS-WEB-RESTANTES.md`.
- §4.5 R36–R39 da especificação de 08/09.
- `HANDOFF-2026-09-09-fidelidade-pranchas.md`:
  "o RECON-013 foi escrito lendo o esquema da tabela em vez do desenho".
- Colunas atuais de `arrival_guide_entries` em `supabase/database.generated.ts`.

## Risks

- **Conteúdo:** artigo local com informação legal desatualizada engana quem chega; `reviewed_at`
  e o ciclo de correção são a mitigação.
- **Acesso:** a origem aponta para conversa de comunidade; D3 impede vazamento por essa ponte.
- **Operacional:** invalidação de cache esquecida faz a correção não aparecer — a prova de D4
  precisa observar a versão vigente depois de aplicar.

## Success metric

Jornada 6 da §10: Guia encontrado, artigo lido com índice funcionando por teclado, sugestão
enviada, curadoria publica, artigo e salvos mostram a versão vigente, solicitante recebe retorno.

## Reopen condition

Se a curadoria passar a ser distribuída (membros editando diretamente), D4 muda.

## Approval

Aprovado em 09/09/2026 pelo dono do produto (Juan), por autorização explícita na sessão de
Claude Code que redigiu este ADR: "Aprovo as adr", referindo-se aos seis ADRs de 09/09/2026
listados em RECON-WEB-EXECUCAO.md.

Destrava o contrato RECON-030.

**Nenhum crítico adversarial revisou este ADR.** A aprovação é humana e direta; a revisão
independente continua exigida por lote, sobre o diff que implementar estas decisões.
