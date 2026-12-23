# ADR-20261116 — bloqueio e denúncia de mensagem pela porta do app

- Status: Aceito por delegação — aguarda ratificação do dono (16/11/2026, lote RUN-165/F09)

Situação hoje: Vigente como contrato de segurança e produto. A interface do app está em reconstrução.
- Decisor: agente coordenador (mandato de 02/11); revisão independente e parecer de segurança registrados no card no fechamento
- Lotes afetados: F09 (conversas, avisos, preferências), fase 6 (troca do `/messages`)

Bloquear fecha a conversa nos dois sentidos, preserva o histórico legível e não avisa a pessoa bloqueada.

## Decisão

1. `POST /api/app/voce/bloqueados` com `{ id }`: sessão + CSRF pelo molde ADR §5; insert em
   `dm_blocks` pelo cliente da sessão — o banco é quem autoriza (permissão de próprio), sem
   `service_role` no cliente; duplicata idempotente; auto-bloqueio recusado; nenhuma resposta
   revela o estado de quem foi bloqueado (404 para id inválido, sem eco de erro do banco).
2. `POST /api/app/mensagens/[id]/denuncia` (alvo `message`), reusando a validação compartilhada
   de `lib/reports` e o mapa de erros das denúncias existentes (visibilidade pela leitura sob a
   sessão → 404; conteúdo próprio → 403; duplicata → 409).
3. Gestos na `Conversa.tsx` com o `Confirmacao` existente; o texto promete apenas o que vale hoje
   ("a conversa com esta pessoa fica fechada") — esconder conteúdo/cortar fila de notificação é a
   frente D1/D2 do ADR-20261023, deliberadamente adiada, e não entra aqui.

   A cópia de `Bloqueados.tsx:80` (promete esconder conteúdo) fica marcada para reconciliar no mesmo card: ou o texto é ajustado, ou D1/D2 vira cartão próprio com o dono decidindo no marco.

4. Preferência de avisos do tipo `messages` ("Mensagens") na UI e no contrato do app (coluna e
   matriz tipo×canal já existem; sem migration).

## Emenda de 17/11/2026 — bloqueio depois de denunciar no app (SEC-015)

Depois de denunciar uma pergunta ou resposta de outra pessoa, o app oferece bloquear sua autoria
com confirmação e usa `bloquear()` pela porta existente `/api/app/voce/bloqueados`. A oferta é
omitida para autoria própria e, quando a lista de bloqueados foi lida, para quem já está bloqueado. Se a
leitura da lista falha, a oferta aparece mesmo assim (decisão do coordenador de 17/11): esconder o gesto
em silêncio é pior, e a porta trata bloqueio repetido de forma idempotente, respondendo "já bloqueado" com
frase fixa. Nenhum erro expõe detalhe técnico. O bloqueio continua sem avisar a pessoa bloqueada.

## Emenda de 18/11/2026 — lote 3 (F09-003)

O lote 3 revoga só o INSERT de `public.dm_messages` para `authenticated`; o SELECT fica. O INSERT
de `public.dm_blocks` fica: `POST /api/app/voce/bloqueados` grava com o cliente da sessão sob a
policy `dm_blocks_insert_self`, e revogá-lo tiraria o bloqueio do app. A pergunta ao organizador do
encontro (`POST /api/app/eventos/[id]/perguntas`), que ainda inseria direto, passa a gravar pela RPC
`send_conversation_message`. A tela `/indicacoes/[id]` sai da web com 307 para `/app/pergunta/[id]`
e o ramo de bloqueio do `ReportButton` sai junto, por ficar sem chamador.
