---
id: ADR-20261203-fichas-de-negocio-nao-reivindicadas
status: Substituído — pelo plano do dono de 03/12/2026 (fichas comunitárias em provider_profiles, emenda do ADR-20261130)
risk: R3
owner: Juan
approved_at: 2026-12-03
expires_at:
linked_plan: Cold start do Bivaque em Manaus — plano revisado (Claude Doc de 03/12/2026)
critic_verdict: pass-with-notes
critic_review: security-auditor 03/12 BLOQUEIA (3 HIGH, 4 MEDIUM, 1 LOW), achados incorporados; 2ª passada LIBERA COM RESSALVAS (3 MEDIUM, 1 LOW), incorporadas; revisão independente pendente
supersedes_in_part: ADR-20260925-pagina-do-negocio (D3 — quem pode ter página); ADR-20260820-conta-de-prestador (entrada só por convite)
---

# Fichas de negócio não reivindicadas, povoadas por dados abertos

> **Substituído em 03/12/2026.** O dono decidiu outro modelo: as fichas de cold-start entram em `provider_profiles` com `owner_user_id` nulo, publicadas de imediato com "É seu negócio? Assumir ou remover" (emenda do ADR-20261130). Este registro fica como histórico do raciocínio sobre fontes abertas, MEI e ilustração por categoria; não é instrução.

## Problem

O plano de cold start de Manaus (decisão do dono em 03/12/2026) exige que a busca por negócios
já responda no primeiro dia: 400 a 600 negócios reais das seis categorias âncora, antes de
qualquer dono se cadastrar. Hoje o banco não aceita isso. `provider_profiles.owner_user_id` é
`not null unique` e aponta para `auth.users`, e a conta de prestador só nasce por convite de um
membro (ADR-20260820-conta-de-prestador). Uma ficha sem dono não tem onde existir.

## Decision

- **D1 — Tabela própria para fichas sem dono.** As fichas povoadas moram em
  `public.business_listings`, separada de `provider_profiles`. Nenhuma policy de ficha com dono
  muda. A busca do app (`search_providers` e a lista por categoria) passa a unir as duas, com a
  marca "Ainda não reivindicado".
  Campos expostos: localidade, categoria, nome fantasia, bairro, CEP, logradouro, telefone,
  horário, latitude e longitude (só quando vierem do OpenStreetMap; nunca inventadas) e estado
  (`nao_reivindicada`, `reivindicada`, `removida`). Para MEI valem só os campos de D4.
- **D2 — CNPJ e origem ficam no esquema `private`.** `private.business_listing_sources` guarda
  o HMAC do CNPJ (não o CNPJ cru), o telefone da Receita com origem `receita` (de MEI também, só para o código de D6),
  `osm_id`, mês da base da Receita e data da importação. Não é lido pelo app nem exposto
  pela Data API. Serve para deduplicar, reimportar e conferir a reivindicação.
- **D3 — Fontes gravadas e conferência pelo Google.** O que se grava vem da base aberta de CNPJ
  da Receita Federal, do OpenStreetMap (ODbL, com a atribuição "© colaboradores do
  OpenStreetMap" visível na ficha) e, se a amostra mostrar valor, do Overture Maps Places
  (CDLA-Permissive-2.0) ou do Foursquare Open Source Places (Apache-2.0). O Google Maps (Places
  API) entra só como conferência, por decisão do dono em 03/12/2026: o `place_id` se liga a uma
  ficha que já nasceu de uma dessas fontes e confirma que o negócio está aberto. Pela cláusula
  "No Creating Content From Google Maps Content" dos termos do Google Maps Platform, o Google não
  decide quem entra, não dá nome e não gera nenhum campo gravado. Do Google o banco guarda só o
  `place_id`; nome, telefone, endereço e horário do Google aparecem ao vivo, com a marca do
  Google, nunca sobre mapa que não seja do Google. A rota que busca o Google ao vivo confere
  antes se o membro pode ver a ficha e nunca aceita `place_id` vindo do cliente.
- **D4 — MEI entra, com o mínimo.** Tudo o que este item diz do MEI vale também para o empresário
  individual (natureza jurídica 213-5, lida do arquivo Empresas), que também é pessoa física. Por decisão do dono em 03/12/2026, o MEI entra na base, só
  com nome fantasia. Do MEI se exibe apenas nome fantasia, categoria, bairro e, por decisão do
  dono em 03/12/2026, o telefone que o próprio negócio publicou (origem OpenStreetMap ou Overture,
  com a origem gravada). Razão social, CPF, logradouro e CEP do MEI nunca são gravados, nem em
  `private`: CEP com bairro aproxima a casa dele. O telefone da Receita do MEI, que costuma ser o
  celular do titular, nunca é exibido: fica só em `private` para o código de D6. Contato adicional
  aparece ao vivo pelo Google, quando houver `place_id`. A base aberta da Receita traz o nome fantasia do MEI em branco. Por
  isso, por decisão do dono em 03/12/2026, o MEI entra com o nome que o próprio negócio publicou no
  OpenStreetMap ou no Overture, quando o telefone dele casa com esse ponto no mesmo bairro (origem do
  nome gravada). Nome do Google nunca é usado. MEI sem esse casamento fica fora até reivindicar. Antes da
  primeira carga ficam prontos a avaliação de legítimo interesse (LGPD, art. 10), o relatório de
  impacto (art. 38) e o aviso com canal de oposição na Política de Privacidade. A base pública da
  Receita não foi tornada pública pelo titular, então vale o art. 7º, § 3º (finalidade, boa-fé e
  interesse público), e não o § 4º. Já o telefone que o próprio negócio divulgou se apoia no § 4º. O importador lê só uma lista fechada de colunas e descarta o
  arquivo bruto.
- **D5 — Remoção sem dano a terceiros.** O membro que vê ficha errada denuncia pela fila de
  `reports`; o operador decide, e a decisão é reversível. O titular, que não é membro e não vê a
  ficha (D9), pede a remoção por uma rota pública declarada em `api-surface.ts`, com a mesma
  resposta exista ou não o CNPJ, limite por IP e por CNPJ e ocultação imediata até a decisão do
  operador, em até 24 horas. O operador confirma a remoção quando o pedido vem do telefone ou
  e-mail da ficha, ou quando a ficha está errada (fechada, outro negócio, endereço residencial);
  na dúvida, remove. A remoção confirmada grava o HMAC do CNPJ (não o CNPJ cru) em
  `private.business_listing_blocklist`, que a reimportação respeita; uma reivindicação aprovada
  desfaz o bloqueio. O HMAC usa chave própria (`BIVAQUE_LISTINGS_HMAC_KEY`), sem reaproveitar a do
  limitador; trocar a chave exige recalcular os hashes, e o importador recusa rodar sem ela.
- **D6 — Reivindicação sem convite, com prova não pública.** O código de 6 dígitos vai só para o
  telefone da base da Receita (guardado em `private` com origem `receita`, D2), nunca para
  telefone vindo do OSM, do Overture ou do Google. Vale também para MEI, com teto de envios
  por ficha e por dia e o mesmo limite de tentativas do código de entrada. Telefone que aparece em
  mais de 3 CNPJs (provável contador) não recebe código: a reivindicação fica só manual. O caminho
  manual exige prova que não seja pública: o operador liga para um número que ele mesmo achou em
  fonte independente, ou recebe declaração assinada pelo gov.br de titular ou sócio do QSA, sem
  gravar CPF. Comprovante de CNPJ nunca basta. Ao confirmar, nasce a conta de prestador sem
  convite: `provider_accounts` ganha a coluna `origem` (`convite` ou `reivindicacao`, com CHECK,
  `invited_by` e `community_id` nulos só nesse caso) e a revogação pelo operador, na mesma
  migration. Os dados passam para `provider_profiles` e a ficha vira `reivindicada`. Isso emenda
  a entrada "só por convite" do ADR-20260820 e o D3 do ADR-20260925 apenas neste caminho; o
  convite de prestador continua valendo.
- **D7 — Cliques só agregados.** "Chamar no WhatsApp" passa por uma rota do app que, depois de
  resolver a sessão, chama uma função que só `service_role` executa e soma um clique em
  `business_listing_clicks (listing_id, mes, total)`, sem grant para anon ou authenticated. A
  repetição do mesmo usuário na mesma ficha no mesmo dia é descartada sem gravar quem clicou (filtro
  efêmero no servidor). O link `wa.me` é montado no servidor a partir da ficha, nunca de parâmetro
  da requisição.
- **D8 — Importação pelo operador, com aprovação.** Um script do servidor, com `service_role`
  autorizado por marcador explícito no código e só no ambiente do operador, carrega lotes que o
  dono aprovou em planilha mantida fora do repositório. A carga em produção é ato do dono. O primeiro lote é a
  amostra de cerca de 250 negócios dos Pinos 1 e 2.
- **D9 — Visibilidade igual à de hoje.** As fichas aparecem só para membros da localidade com
  `kind='current'` e `access='active'`, dentro do app. Como `search_providers` é SECURITY
  DEFINER, o filtro de localidade e de estado vai dentro do UNION. Páginas públicas de SEO são outra decisão, no ADR do proxy.
- **D10 — Categorias novas.** Entram `lavanderia`, `gas_e_agua` e `artigos_militares` no enum
  `provider_category`. Mercadinho e conveniência ficam em `alimentacao`.
- **D11 — Foto.** A ficha não reivindicada mostra a ilustração da categoria. Nenhuma foto de
  terceiros é baixada ou exibida (Google, Mapillary e similares ficam fora). Depois de reivindicar,
  o dono envia as próprias fotos pelo fluxo de upload, que passa pelo `sanitize-image`. Escolha do
  dono em 03/12/2026.

Fica igual: as fichas com dono, o convite de prestador, os pedidos de orçamento (desligados em
ficha não reivindicada) e a cobrança, que continua fora do lançamento.

## Alternatives considered

1. **Dono nulo em `provider_profiles`.** Reaproveita telas e busca, mas reescreve todas as
   policies que assumem dono e mistura dado importado com dado declarado pelo membro. Recusada
   pelo risco de regressão de RLS.
2. **Google Places como fonte gravada.** Mais completo em Manaus, mas os termos proíbem guardar
   o conteúdo. Recusada como fonte gravada; aceita como cruzamento e exibição ao vivo (D3).
3. **Só fichas criadas por membros e convites.** Sem risco de dado, mas a busca nasce vazia,
   o problema central do cold start. Recusada pelo dono em 03/12/2026.
4. **Planilha estática no Guia.** Rápida, mas sem reivindicação, remoção ou contagem de cliques.
   Recusada.

## Market or reference baseline

Yelp e Google Maps nasceram com fichas pré-populadas e "Reivindique este negócio", com
verificação por telefone ou documento. Diretórios locais de Manaus citados no plano (Loqal,
ACHA) cruzam Google com CNPJ. Nextdoor mostra negócios recomendados por vizinhos, com página
reivindicável.

## Proposed divergence from baseline

Não grava conteúdo do Google, não mostra a ficha fora do app e não grava razão social de MEI.
O motivo é privacidade (LGPD) e os termos do Google.

## Evidence and sources

- `supabase/migrations/20260825185327_provider_showcase.sql` (dono obrigatório, enum de 12
  categorias) e `20260822014934_provider_accounts.sql` (conta só por convite).
- ADR-20260925-pagina-do-negocio (D3) e ADR-20260820-conta-de-prestador.
- Decisões do dono em 03/12/2026 na thread "Melhorar o plano de cold start em Manaus": povoar
  400 a 600 negócios, fonte CNPJ aberto + OpenStreetMap, começar por ADR e amostra; incluir MEI e
  cruzar com o Google Maps.
- Termos do Google Maps Platform: https://cloud.google.com/maps-platform/terms/maps-service-terms
- Licença ODbL do OpenStreetMap: https://www.openstreetmap.org/copyright
- LGPD, Lei nº 13.709/2018, art. 7º, IX e § 3º, e art. 10 (legítimo interesse e dado de acesso público).

## Benefits

A busca responde no primeiro dia. Cada clique vira prova de demanda para a venda futura. O dono
do negócio controla a ficha (assume ou remove) sem depender de convite.

## Risks and mitigations

- **Dado pessoal de MEI.** Mitigado por D4, D5 e pelo CNPJ só em `private`.
- **Custo e termos do Google.** Exibição ao vivo dentro da franquia mensal grátis, com cache só
  do que os termos permitem; a chave fica no servidor e o limite de chamadas é alarmado.
- **Telefone do contador.** Flag na importação (telefone repetido em mais de 3 CNPJs) e
  reivindicação manual pelo operador.
- **Ficha desatualizada.** Reimportação mensal; ficha cujo CNPJ deixou de estar ativo sai.
- **Reivindicação indevida.** Mitigada por D6: código só ao telefone da Receita, teto de envios e
  tentativas, e caso manual com prova não pública; comprovante de CNPJ nunca basta.
- **Abuso da rota de cliques.** Limite por sessão; o número é indicativo, não faturável.

## Validation

pgTAP: RLS habilitada e forçada nas tabelas novas; anon e authenticated sem privilégio em
`private.*` e sem escrita direta nas tabelas novas; membro current/active lê a própria
localidade; membro de outra localidade, membro `leaving`, prestador e anônimo leem zero, na
tabela e em `search_providers`; fichas `removida` e `reivindicada` fora da busca; reimportação
respeita a blocklist; reivindicação recusa código errado, vencido, reusado, a 7ª tentativa e
telefone sinalizado; duas reivindicações simultâneas terminam com um vencedor só; o operador
revoga conta reivindicada; as colunas `razao_social`, `cpf` e `email` não existem; a ficha ocultada some da busca na hora;
uma reivindicação aprovada desfaz o bloqueio. E2E da ficha não reivindicada em 375, 768 e 1440. Nenhum CPF, razão social de MEI, nem
logradouro ou CEP de MEI na carga, e nenhum telefone de MEI exibido com origem `receita` (teste
de varredura do lote importado).

## Reopen conditions

Reclamação formal de titular, mudança nos termos do OpenStreetMap ou da base da Receita, ou
decisão do dono de publicar fichas fora do app.
