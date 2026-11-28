# ADR-20261128 — vínculo familiar aceito, lido pela sessão

- Status: **Aceito por delegação — aguarda ratificação de Juan**. Revisão independente e parecer de segurança ainda pendentes.
- Autorização: CEO no canal Operação Bivaque, 28/11/2026 — "Autorizo o dado mínimo por delegação R3, sujeito a revisão e ratificação de Juan".
- Base: `349b1515ad3de795b803d232f165d0a4ab37b23f`.
- Autoridade: ADR-20261122-entrada-enxuta (Aceito, dono 22/11), ADR-20261116-perfil-transferencia-e-afiliacao-no-app (afiliação privada), ADR-20261111-convite-familiar-pela-sessao (posse derivada de `auth.uid()`), decisão de Produto de 27/11 e contrato `docs/agents/tasks/ENTRA-001.task.yml`.

## Problema

O cartão "Comece no Bivaque: N de 5" (ADR-20261122) tem o item Família. Produto fechou o recorte: **um booleano `vinculoAceito` da própria sessão**, verdadeiro para titular e pessoa vinculada com vínculo aceito; convite pendente, revogado, expirado ou ausente não conta. Nenhum nome, id ou e-mail de familiar pode ser exposto.

## Evidência do código

- `supabase/migrations/20260802000200_private_trust_family_foundation.sql:67` — `private.family_account_links` tem `holder_user_id` e `family_user_id` e FK que exige convite `accepted`.
- `supabase/migrations/20260802000400_trust_invitation_helpers.sql:128-142` — o aceite insere o link; `:89-93` só revoga convite `pending`. Vínculo aceito = linha no link; pendente/revogado/expirado não gera linha.
- `supabase/migrations/20261023110200_admitted_family_holder.sql:28` — `has_verified_family_holder(uuid)` cobre só o dependente, exige titular verificado e dá execute só a `service_role`. Não serve.
- `supabase/migrations/20260802000300_foundation_rls.sql:33` — `grant usage on schema private to authenticated, service_role` já existe e é preservado; nenhum grant de tabela é aberto.
- `supabase/config.toml` — a Data API expõe só `public` e `graphql_public`; o schema `private` fica fora dela.

## Decisão (emenda de 28/11, por delegação R3)

A menor função aditiva tem duas camadas:

1. **Privilegiada, em `private`:** `private.familia_vinculo_aceito()` — `language plpgsql`, `stable`, `security definer`, `set search_path = ''`, sem parâmetros. Faz `auth.uid()` e recusa com `28000` quando nulo; devolve `exists` em `private.family_account_links` com `holder_user_id = uid **ou** family_user_id = uid`. Só isso: nenhum campo de familiar, nenhum predicado de verificação, nenhum id de terceiro.
2. **Pública, em `public`:** `public.familia_vinculo_aceito()` — `language sql`, `stable`, **`security invoker`**, `set search_path = ''`, sem parâmetros, `select private.familia_vinculo_aceito()`. Não eleva privilégio: quem chama é `authenticated`, o definer privilegiado fica confinado ao `private`.

Grants mínimos: `revoke all` de `public`, `anon` e `service_role` nas duas funções; `grant execute` só a `authenticated`. O USAGE de `private` já existente permanece como está; nenhuma table grant, policy, RLS, coluna ou função existente é alterada. O wrapper devolve só booleano e é a única superfície da Data API.

## Escopo desta rodada e fronteira

Só migração nova, tipos públicos gerados e pgTAP. O endpoint `GET /api/app/voce/familia` (campo `vinculoAceito` no topo, preservando `{familia}`; falha de leitura → 503) e o cartão ficam com Backend e Frontend; nenhum arquivo de rota, interface ou app é tocado aqui.

Provas exigidas: pgTAP com titular e dependente verdadeiros; negativos de ausência, pendente, revogado, expirado, link removido e sem sessão (`28000`); grants positivo em `authenticated` e negativo em `anon`, `public` e `service_role`; fronteira da Data API provada pela ausência do schema `private` na configuração e pela negação de acesso direto. Antes de ratificar: revisão independente e parecer de segurança.

Execução em 28/11: pgTAP 24/24 verde em container descartável exclusivo (`bivaque-familia-001-db`, porta 55622) com dados sintéticos; `db advisors` sem achados de erro; contrato `FAMILIA-001` validado (R3). O CLI fixado não conseguiu abrir o pipe do Docker neste processo, então `migration up`/lint rodaram por `--db-url` e o pgTAP foi executado com `psql` dentro do container; `gen types` também exige Docker, e a entrada da RPC foi acrescentada ao arquivo de tipos públicos no molde das demais funções sem parâmetros, com sintaxe conferida por `tsc`. `db lint` apontou um erro pré-existente e alheio em `public.request_account_deletion` (`account_deletion_window`), sem relação com esta mudança. Nenhuma stack alheia, migration aplicada, ambiente ou produção foi alterada.
