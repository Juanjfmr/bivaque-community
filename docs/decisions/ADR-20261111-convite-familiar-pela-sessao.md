# ADR-20261111-convite-familiar-pela-sessao

Status: Aceito por delegação — aguarda ratificação

Situação hoje: Vigente com a emenda de 16/11; a porta pública deriva a posse da sessão, conforme o [ADR-20261128](ADR-20261128-vinculo-familiar-da-sessao.md).

Data: 11/11/2026

## Decisão

1. **Posse pela sessão, no banco.** A porta pública deriva o titular de `auth.uid()`; a função privada continua recebendo o ID e é restrita ao papel de serviço. A rota resolve a sessão e usa o cliente da sessão nas escritas.
2. A posse e os limites foram tratados na emenda de 16/11.
3. **Nenhuma recusa revela dado.** As frases de recusa do convite não carregam e-mail, digest, hash,
   token nem código; a prova de que as recusas reais não revelam dados segue pendente no [backlog](../BACKLOG.md).
4. **O código do convite não vira log público.** O código em claro que fica em
   `public.outbox.payload` para o envio de e-mail é lido como retenção do outbox e visitado pelo
   cartão F10-R3-OUTBOX-RETENCAO quando o envio por Resend for ligado (BLOCK-RESEND).

## Consequências

- A superfície privilegiada do convite passa a ter prova positiva (titular) e negativa (outro
  membro, anon) dentro do banco, não só no TypeScript.
- `is_verified_holder`/`has_accepted_family` continuam respondendo sobre id alheio até
  F10-R3-HELPER-ENUMERACAO; não há caminho de cliente que os chame com id de terceiro.

## Emenda de 16/11/2026 — a posse e os tetos passam a ser do banco

A auditoria independente do `security-auditor` de 16/11 sobre a main `3c4dc55f` (A2-1 a A2-4)
mostrou que o item 1 desta decisão continuava só no papel: `private.create_family_invitation`
recebia `p_inviter_user_id` sem comparar `auth.uid()`, o teto de 5 convites ativos podia ser
superado em corrida, o limite de envio não existia sem `UPSTASH_*` (fail-open) e as Server Actions
antigas de `lib/convite/familia-acoes.ts` ecoavam `error.message` e devolviam `{ code, token }` ao
navegador. Decidido por delegação em 16/11, no lote SEC-011:

1. **A porta pública não recebe id de titular.** `public.create_family_invitation`,
   `public.revoke_family_invitation` e `public.resend_family_invitation` derivam o titular de
   `auth.uid()` e respondem `28000` sem sessão (molde de `public.declare_locality_transfer`). Têm
   `execute` só para `authenticated`, com `revoke` explícito de `public`/`anon` na mesma migration.
   As assinaturas que aceitavam `p_inviter_user_id` são removidas (`drop function`): `service_role`
   não é identidade de ninguém (supabase/AGENTS.md), e um chamador privilegiado futuro não pode
   voltar a escolher em nome de quem o convite nasce. A rota continua resolvendo a sessão antes de
   abrir o cliente privilegiado, e usa o cliente da sessão nas três escritas.
2. **Os tetos são conferidos dentro da função, sob trava por titular.** O teto de 5 convites ativos
   e o teto de 10 envios por hora (`private.family_invite_send_gate`, contando as linhas criadas na
   janela) rodam sob `pg_advisory_xact_lock` por titular — a mesma trava de
   `lock_family_invite_code_attempts`. Valem para chamada direta pela Data API, não só para a rota.
3. **Upstash opcional; o limite do banco vale sempre.** Quando configurado, Upstash é a
   primeira barreira; quando ausente, a rota segue para a função, que aplica o teto sob trava.
4. **O código morto sai.** `/configuracoes/familia` já era 307 para `/app/voce`
   (`next.config.ts`); a página e as Server Actions de `lib/convite/familia-acoes.ts` saem com os
   seus testes, junto das referências em `configuracoes-nav.tsx` e no mapa de captura. Quem convida
   é o app, pela porta `/api/app/voce/familia`. O reenvio não ganha rota nem tela: a função do banco
   fica, com a mesma derivação de posse.

A prova é `supabase/tests/family-invite-session-ownership.sql` (positivo do titular, negativo de
outro membro e de anon, `28000` sem sessão, trava por titular, os dois tetos com frase fixa) e o
teste unitário sem Upstash prova que a rota chama a função e repassa a recusa fixa do teto, sem `error.message`. As dez frases
fixas de recusa continuam provadas, agora com a do teto de envios ao lado delas.

## Revisão

Revisão independente e `security-auditor`: parecer do lote RUN-030/RUN-031 em
`docs/agents/reviews/2026-11-11-revisao-r3-f10-familia.md`. Entra em
`docs/decisions/RATIFICACAO.md` no mesmo commit, com Ratificação `—` até o dono decidir.
