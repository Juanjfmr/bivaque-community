# ADR-20261118-convite-familiar-so-no-app

Status: Aceito por delegação — aguarda ratificação

Situação hoje: Vigente quanto ao redirecionamento e à superfície do proxy.

Data: 18/11/2026

## Contexto

A tela antiga usava senha e cliente de serviço sem sessão. A entrada segue o [ADR-20261101](ADR-20261101-entrada-unica-por-codigo.md).

## Decisão

1. A pasta `apps/web/app/(preauth)/convite` sai inteira: página, formulário, Server Actions com
   senha e cliente de serviço, e o estilo. Sai junto `lib/convite/form-error.ts`, que só a tela usava.
   `lib/convite/provision.ts` e `lib/convite/hint.ts` ficam, porque as rotas do app e o envio do
   convite os usam.
2. `next.config.ts` redireciona com 307: `/convite?codigo=X` vai para `/app/entrar?convite=X`, e
   `/convite` sem código (inclusive `?legado=1`) vai para `/app/entrar`. A regra é exata: `/convite/x`
   nunca existiu e segue o portão do proxy. O Next junta a query original ao destino, então o
   Location fica `/app/entrar?codigo=X&convite=X`; o código já estava na URL pedida, a porta só lê
   `convite` e apaga a query inteira quando o código é válido. O valor capturado só entra na query,
   codificado; o caminho do destino é fixo.
3. `/convite` sai da superfície pública do proxy (`lib/security/route-surface.ts`): o redirect roda
   antes do proxy, então o caminho não precisa mais ser público. Emenda a lista de entradas exatas
   do [ADR-20261110-superficie-publica-do-proxy](ADR-20261110-superficie-publica-do-proxy.md).


## Pendências

Os exports `INVITE_CODE_FORMAT` e `inviteMessageForStatus` permanecem em `lib/convite/code.ts`; a limpeza consta em TROCA-RESIDUOS.
