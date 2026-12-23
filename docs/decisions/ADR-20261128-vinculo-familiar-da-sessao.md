# ADR-20261128 — vínculo familiar aceito, lido pela sessão

- Status: **Aceito por delegação — aguarda ratificação de Juan**. Revisão independente e parecer de segurança ainda pendentes.

Situação hoje: Vigente quanto à consulta pela sessão; revisão independente, parecer de segurança e ratificação seguem pendentes.
- Autorização: CEO no canal Operação Bivaque, 28/11/2026 — "Autorizo o dado mínimo por delegação R3, sujeito a revisão e ratificação de Juan".
- Base: `349b1515ad3de795b803d232f165d0a4ab37b23f`.
- Autoridade: ADR-20261122-entrada-enxuta (Aceito, dono 22/11), ADR-20261116-perfil-transferencia-e-afiliacao-no-app (afiliação privada), ADR-20261111-convite-familiar-pela-sessao (posse derivada de `auth.uid()`), decisão de Produto de 27/11 e contrato `docs/agents/tasks/ENTRA-001.task.yml`.

## Problema

O cartão "Comece no Bivaque: N de 5" (ADR-20261122) tem o item Família. Produto fechou o recorte: **um booleano `vinculoAceito` da própria sessão**, verdadeiro para titular e pessoa vinculada com vínculo aceito; convite pendente, revogado, expirado ou ausente não conta. Nenhum nome, id ou e-mail de familiar pode ser exposto.

## Decisão (emenda de 28/11, por delegação R3)

A menor função aditiva tem duas camadas:

1. **Privilegiada, em `private`:** `private.familia_vinculo_aceito()` — `language plpgsql`, `stable`, `security definer`, `set search_path = ''`, sem parâmetros. Faz `auth.uid()` e recusa com `28000` quando nulo; devolve `exists` em `private.family_account_links` com `holder_user_id = uid **ou** family_user_id = uid`. Só isso: nenhum campo de familiar, nenhum predicado de verificação, nenhum id de terceiro.
2. **Pública, em `public`:** `public.familia_vinculo_aceito()` — `language sql`, `stable`, **`security invoker`**, `set search_path = ''`, sem parâmetros, `select private.familia_vinculo_aceito()`. Não eleva privilégio: quem chama é `authenticated`, o definer privilegiado fica confinado ao `private`.

Grants mínimos: `revoke all` de `public`, `anon` e `service_role` nas duas funções; `grant execute` só a `authenticated`. O USAGE de `private` já existente permanece como está; nenhuma table grant, policy, RLS, coluna ou função existente é alterada. O wrapper devolve só booleano e é a única superfície da Data API. O schema `private` não é exposto pela Data API.

## Escopo desta rodada e fronteira

A rota `GET /api/app/voce/familia` retorna `vinculoAceito` junto de `{familia}`; falha de leitura retorna 503.

Provas exigidas: pgTAP com titular e dependente verdadeiros; negativos de ausência, pendente, revogado, expirado, link removido e sem sessão (`28000`); grants positivo em `authenticated` e negativo em `anon`, `public` e `service_role`; fronteira da Data API provada pela ausência do schema `private` na configuração e pela negação de acesso direto. Antes de ratificar: revisão independente e parecer de segurança.
