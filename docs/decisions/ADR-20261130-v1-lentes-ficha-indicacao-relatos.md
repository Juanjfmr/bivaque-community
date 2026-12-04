---
id: ADR-20261130-v1-lentes-ficha-indicacao-relatos
status: Aceito por delegação — aguarda ratificação
risk: R3
owner: Juan
approved_at: 2026-11-30
expires_at:
linked_plan: docs/agents/tasks/V1-001.task.yml a V1-005.task.yml
critic_verdict: pending
critic_review: security-auditor e revisão independente em cada lote R3 (V1-003, V1-004, V1-005)
---

# V1 depois do beta: base PWA, lentes, ficha rica, indicação com consentimento, Mudança e relatos

## Problem

Em 30/11/2026 o dono trouxe a "Spec V1" e um pacote de PRs (V1.2 a V1.5) gerado fora do repositório.
A spec original travava o app em Manaus, tirava Mercado, Você e Conversas da navegação e duplicava
rotas; a versão revisada (pasta do projeto, `specs/Bivaque-Spec-V1-revisada.md`) mantém a navegação
atual e abre na cidade do perfil. A revisão do pacote contra a `main` (`e0c9a06`) achou defeitos que
impedem aplicar os arquivos como estão:

1. Toda policy nova compara `locality_memberships.access = 'full'`; o enum
   `locality_membership_access` só tem `active` e `read_only`, então as migrations falham.
2. A família do relato era derivada de `community_invitations` (convite de grupo legado). O vínculo
   real é `private.family_account_links` (`holder_user_id`, `family_user_id`). A função
   `family_household_key` ficava aberta a `authenticated` e revelava o titular de qualquer pessoa.
3. A indicação aceita não se ligava a ficha nenhuma; a limpeza de 14 dias não tinha quem a rodasse;
   o token fugia do padrão `bytea` de 32 bytes dos convites existentes.
4. O relato criava uma tabela paralela à `reports`, que já aceita o alvo `provider_profile`, e a
   "pausa imediata" só marcava um campo.
5. A lente "Vila" não tem dado no banco (o perfil guarda só `neighborhood`), e a vila militar de
   alguém é dado de localização sensível.
6. Nenhuma tabela nova tinha RLS forçada nem grants mínimos; nenhum pacote trazia pgTAP.

## Decision

O pacote é descartado como código; o conteúdo vira cinco contratos (`V1-001` a `V1-005`) com estas
decisões de dados, tomadas por delegação:

- **Lentes.** Lançam Cidade e Bairro. Bairro usa o `profiles.neighborhood` do próprio membro e o
  bairro já guardado nos conteúdos; quem não tem bairro vê só Cidade. **Vila fica fora** até haver
  fonte de dado e decisão própria; não se cria coluna de vila.
- **Acesso por cidade.** Toda policy nova reusa o predicado existente de pertença à cidade
  (`private.is_locality_member(uuid)` ou equivalente já usado nas tabelas de conteúdo, com veto de
  conta suspensa do ADR-20261118), nunca uma comparação literal de enum.
- **Ficha rica.** `opening_hours` (texto curto) e `neighborhoods_served` na ficha, editáveis só pelo
  dono; preço de referência reusa `provider_catalog_items.price_cents`. Notas datadas da vizinhança
  (emenda de 30/11 após a reprovação da revisão e da auditoria de segurança do V1-003):
  - **Regras de dono.** O responsável não escreve nota na própria ficha; no máximo 3 notas por pessoa
    em cada negócio e 10 por dia no total. O limite roda no gatilho de gravação, nesta ordem: veto de
    conta (suspensa ou com exclusão pedida recebe o erro do veto, nunca o do limite), lock consultivo
    por pessoa (`pg_advisory_xact_lock`, para duas notas simultâneas não furarem a conta), checagem de
    visibilidade (negócio inexistente e negócio que a pessoa não vê dão o mesmo `business not found`,
    nunca "limite": o limite não vira oráculo de existência) e só então as contagens. Nota ocultada
    pelo operador ou removida pelo autor continua contando: apagar e republicar não libera vaga.
  - **Anonimato sem filtro de bloqueio.** A leitura **não** esconde a nota de quem bloqueou o autor, nem
    o contrário. Esconder faria do bloqueio um oráculo de autoria: bloquear alguém e reler a ficha diria
    se foi essa pessoa quem escreveu. A nota some só para conta com exclusão pedida ou apagada. O
    autor nunca é devolvido (sem grant de coluna; RPC de leitura sem a coluna). Nota de outra pessoa sai
    só com a data (meio-dia de Brasília, sem a hora real) e a paginação usa cursor opaco (o id da última
    nota), sem horário; a própria nota sai com a hora real. A hora exata também não vaza pela leitura
    direta: `authenticated` não tem SELECT em `created_at` (a RPC de escrita devolve `now()`, igual ao
    valor gravado na mesma transação). A âncora do cursor continua valendo se a nota foi removida,
    ocultada ou o autor pediu exclusão depois de entregue, desde que seja do mesmo negócio e da cidade
    atual dele.
  - **Remoção pelo autor é lógica.** Não há DELETE para o cliente: `delete_my_provider_neighbor_note(
    negócio, nota)` (definer, com o veto de conta) marca `author_deleted_at`. A nota some para todos,
    inclusive para o autor, mas a linha fica: a denúncia aberta contra ela continua com texto e autora na
    fila do operador, `resolve_report` (ocultar ou remover) funciona sobre ela e a vaga não volta. O
    **expurgo físico** de notas removidas fica **fora do V1-003** (item no cartão `MVP-RETENTION-PURGE` do quadro). A RPC só remove a nota
    do negócio informado pela URL. Quando a conta do autor é apagada, a FK em cascata leva a linha.
  - **Riscos residuais aceitos.** (1) Canal de tempo: quem monitora a ficha, em especial o dono, consegue
    datar uma nota nova pela hora em que ela aparece; a mitigação é a data sem hora na tela e na API, e
    não se muda o código. (2) Autor que pede exclusão da conta: a nota some para os outros na hora, mas
    quando a conta é de fato apagada a cascata leva a linha e a denúncia aberta perde a evidência; o
    operador decide dentro do prazo de exclusão.
  - **A defesa é a denúncia.** `provider_neighbor_note` entra em `report_target_type`; a denúncia usa a
    rota existente `/api/app/denuncias` (alvo conferido pela RLS do próprio membro, autodenúncia
    recusada), a fila do operador (lista e detalhe, "Nota da vizinhança") mostra o texto, a autora com
    link para suspensões e o negócio, inclusive de nota removida pelo autor, e `resolve_report` oculta ou
    remove a nota (`is_deleted`: some para todos, a linha fica como evidência e o autor não a remove).
    Toda nota alheia tem "Denunciar" na ficha.
  - **Escrita só de membro ativo.** A leitura exige ser membro da cidade (`private.is_locality_member`);
    a gravação exige membro **ativo** (`private.is_active_locality_member`, `access = 'active'`): quem
    está em `read_only` lê a ficha do prestador civil, mas não escreve. A gravação do app passa pela
    RPC `add_provider_neighbor_note` (`security invoker`: a RLS vale inteira) e o autor vem de
    `auth.uid()` por padrão da coluna; apagar passa pela RPC `delete_my_provider_neighbor_note`
    (definer, com o veto de conta, que a rota separa de "não é sua").
  - **A nota segue a cidade atual do negócio.** A cidade da nota é a do alcance do negócio, derivada no
    banco (nunca enviada); se o negócio muda de cidade, a nota da cidade antiga não migra nem vaza: a
    leitura exige que a cidade da nota seja a atual do negócio. Nenhum dado de afiliação.
- **Indicação com consentimento.** A indicação nasce `pending_consent`, invisível a qualquer leitura
  de membro ou anônimo. Token aleatório de 32 bytes, guardado só como digest `bytea`. GET mostra a
  prévia sem consumir; só POST decide: aceitar cria (ou liga) a ficha de negócio visível na cidade;
  recusar apaga a linha. Pendência com mais de 14 dias é apagada por job `pg_cron` diário e também
  tratada como inexistente na leitura. Telefone de terceiro só existe enquanto pendente ou aceito.
  "É seu negócio? Assumir ou remover" grava pedido pela rota do servidor, com limite por IP.
- **Relatos.** Estendem `reports` (alvo `provider_profile`) e a rota de denúncia do app; nada de
  tabela paralela. A família vem de `private.family_account_links` dentro de função `private`
  (titular e familiares contam como um); nenhuma função pública devolve o titular. Duas famílias
  distintas abrem revisão com prazo de 24 h na fila do operador; `seguranca` oculta o negócio da
  listagem até a revisão; conduta/assédio não exige contato prévio.
- **Mudança.** Coleção no Mercado com mês previsto (`MM/AAAA`, validado no banco) e o endereço segue a
  escolha exato/aproximado do ADR-20261116 (CEP no anúncio); nenhum dia exato em lugar algum.
- **Base PWA (V1-001)** é só `apps/app` e vem primeiro.

Fica igual: navegação (Início · Comunidade · [Criar] · Mercado · Você, Conversas no topo), abertura na
cidade do perfil, BLOCK-AFFILIATION.

## Alternatives considered

1. Aplicar o pacote e corrigir na PR: recusado, as migrations nem aplicam e o relato vazaria família.
2. Tabela própria de relatos com contagem por família: recusado, duplica a moderação de `reports`.
3. Vila como lente com coluna nova no perfil: adiado, cria dado sensível sem decisão do dono.
4. Indicação publicada sem consentimento com remoção a pedido: recusado (LGPD, dado de terceiro).

## Market or reference baseline

Nextdoor usa vizinhança e cidade como escopos; recomendações de negócio dependem de o negócio
reivindicar a página. LGPD art. 7º: dado de terceiro precisa de base legal; consentimento explícito é
a base escolhida aqui.

## Consequences

Cinco lotes, um por PR. V1-003 a V1-005 passam por `security-auditor` e revisão independente; o
resultado entra em `RATIFICACAO.md`.

## Emenda de 03/12/2026 — fichas comunitárias de cold-start (substitui a trava de pré-consentimento)

Status da emenda: **Aceito por delegação — aguarda ratificação** (lote COLD-001).

**Decisão do dono (03/12).** A trava `pending_consent` da V1-004 sai. No lugar dela, entra o diretório
de cold-start: negócios identificados na base de classificados da comunidade viram ficha
comunitária **publicada de imediato**, aguardando o responsável assumir ou pedir a remoção. A carga
inicial são 388 negócios de Manaus. A indicação de terceiro com token e aceite (V1-004 original) não é
construída; o PR #361 fica fechado e é substituído por este lote.

- **Finalidade e oposição.** Os contatos são tratados para encontrar e chamar negócios, com
  possibilidade de oposição pelo fluxo "Assumir ou remover". A indicação por terceiro não comprova
  divulgação pelo próprio titular; a avaliação da base legal deve considerar a origem de cada registro. A alternativa 4 acima ("publicada sem consentimento com remoção a pedido") passa a valer
  preservando o pedido de oposição e a finalidade de contato comercial.
- **Modelo.** A ficha comunitária é uma linha de `provider_profiles` com `owner_user_id` nulo,
  `listing_source = 'seed_whatsapp'` ou `'seed_directory'` e `claimed_at` nulo. A unicidade de
  `owner_user_id` vale para valores não nulos. `seed_referrals_count` é o número de indicadores únicos
  da carga, separado do contador vivo de conversas do ADR-20260925.
- **Visibilidade.** A ficha sem dono com alcance `free` é vista por membro da cidade
  (`private.is_locality_member`, `active` e `read_only`) ou da comunidade aprovada; anônimo e outra
  cidade não veem. O telefone continua fora do `SELECT` direto (SEC-002) e sai só pela RPC
  `get_provider_contact_phones`, com o mesmo predicado de `get_provider_contact_phone`.
- **Telefone e privacidade.** A carga usa os números normalizados da base, inclusive 0800. A
  importação compara formatos nacionais e com prefixo 55 em operação transacional para evitar
  duplicatas. Não há unicidade global em edições de donos: uma rejeição poderia revelar a existência
  de um telefone privado (SEC-002).
- **Sem dono, sem pedido.** `service_requests` recusa ficha sem dono; a ficha comunitária oferece
  "Chamar no WhatsApp" e "Salvar negócio". Toda ficha pública, com ou sem dono, mostra "É seu negócio?
  Assumir ou remover".
- **Assumir ou remover.** O pedido vai para `public.provider_claim_or_removal_requests` (RLS forçada,
  sem grant a `anon` e `authenticated`), escrito só pela rota do servidor `POST
  /api/app/negocios/[id]/reivindicacao`, que responde sempre 202 com o mesmo corpo, tem limite por IP com
  chave HMAC e não revela se o negócio tem dono. Telefone e texto do pedido não vão para logs nem
  Sentry.
- **Retenção depois da remoção.** Concluída uma remoção, a ficha é apagada logicamente e nome,
  telefones, Instagram, link, descrição e fotos são apagados; o pedido perde contato e nota. Fica só o
  SHA-256 do telefone normalizado em tabela do schema `private` sem grant a cliente, consultado pelo seed
  para não reimportar o negócio. O hash não volta para a tela nem para a API.
- **Bairros.** `neighborhoods_served` da carga só leva bairros reais de Manaus; referência a vila
  militar vira bairro civil ou fica vazia (alcance da cidade), sem expor vila (BLOCK-AFFILIATION).

Alternativas consideradas na emenda: (a) manter `pending_consent` e chamar cada negócio antes de
publicar, recusada pelo dono (diretório vazio no lançamento); (b) tabela própria
`indicated_businesses` do PR #361, recusada (dois diretórios para a mesma coisa); (c) publicar sem o
"Assumir ou remover", recusada (sem oposição prática, fere o art. 18).

## Emenda de 04/12/2026 — telefone em E.164 com índice único

Status da emenda: **Aceito por delegação — aguarda ratificação** (lote COLD-001).

**Decisão do dono (04/12).** Todo telefone de `provider_profiles` é gravado em E.164 brasileiro:
`+55` seguido do número nacional sem o zero de discagem. Celular e fixo: `+55` + DDD + número
(`(92) 98888-7777` vira `+5592988887777`). 0800: `+55` + `800` + número (`0800 123 4567` vira
`+558001234567`).

- **Regra única de escrita.** `private.phone_e164(text)` é imutável, com `search_path` vazio, aceita
  os formatos que já existem hoje (com/sem `+55`, com máscara, 0800) e devolve `null` para vazio;
  valor não reconhecido levanta erro. Um trigger `before insert or update of contact_phone,
  secondary_phone` normaliza toda escrita — dono, seed e rota de serviço — e o backfill da migration
  converte as linhas existentes com a mesma função.
- **Unicidade parcial.** `provider_profiles_contact_phone_active_uq` é único em `contact_phone` para
  as fichas ativas (`is_deleted = false`). Antes de criá-lo, a migration levanta erro listando só a
  contagem de duplicatas ativas, nunca o número.
- **Tela.** O app exibe o telefone formatado a partir do E.164 e disca 0800 como `tel:08001234567`.
  "Chamar no WhatsApp" (`https://wa.me/` + E.164 sem o `+`) só aparece para celular: 9 dígitos após
  o DDD começando por 9. Fixo e 0800 usam "Ligar".
- **Supressão.** O hash de `private.cold_start_suppressed_phones` passa a ser SHA-256 do E.164. Para
  hashes gravados antes desta emenda (nacional e com o zero de discagem, como `0800...` e `0` + DDD), a importação
  compara os formatos equivalentes — assim ficha removida não volta com outro formato.
- **Risco residual.** O índice único é um oráculo: uma tentativa de escrita com telefone de outra
  ficha falha com `23505`. No caminho do dono a rota traduz o código para erro genérico e amigável,
  sem dizer que o número já existe; a mensagem não confirma a existência de terceiro.
- **Passo antes de avançar `producao`.** A regra só aceita número brasileiro plausível (DDD 11–99,
  celular com 9, fixo de 2 a 5, 0800). A migration falha alto, informando só contagens, se houver
  telefone que não converte (estrangeiro ou implausível, que a constraint antiga
  `^\+?[0-9]{10,15}$` aceitava) ou duplicata ativa após a conversão (titulares podiam repetir número).
  Antes de publicar, o dono roda na produção uma auditoria só de leitura dessas duas contagens e,
  se alguma for maior que zero, corrige ou desativa as linhas à mão; só então a migration avança.
