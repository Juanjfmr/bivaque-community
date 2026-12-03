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

## Emenda — Indicação com consentimento (V1-004, 03/12/2026)

Decidido por delegação na execução do V1-004. Status da emenda: `Aceito por delegação — aguarda
ratificação`, com `security-auditor` e revisão independente pendentes (não feitos pelo executor).

- **A indicação pendente mora em `private`.** `private.professional_indications` não tem privilégio
  nem policy para ninguém, nem `service_role`; só as funções `security definer` com `search_path = ''`
  a tocam. Guarda `display_name`, `contact_phone`, categoria, o digest `sha256` do token (`bytea`
  de 32 bytes, único) e `created_at`. Nenhuma coluna sensível é legível pelo cliente: nome, telefone
  e hora da indicação não saem pela API de dados em nenhum estado pendente.
- **Quem indicou vê só "aguardando confirmação".** `list_my_professional_indications()` devolve
  id, área e estado, apenas de pendências com menos de 14 dias. O nome e o telefone digitados não
  voltam. O link aparece uma única vez, na resposta da criação (token de `gen_random_bytes(32)`,
  hexadecimal de 64 caracteres, nunca gravado em claro). Quem indicou pode retirar a própria
  pendência (apaga a linha).
- **GET lê, POST decide.** `read_professional_indication(text)` é `STABLE`: não escreve. Devolve
  nome, área e cidade só se o token existe, está pendente, tem menos de 14 dias e o indicador não
  está suspenso nem pediu exclusão de conta; qualquer outro caso (malformado, desconhecido,
  vencido, já decidido) é a mesma resposta vazia e a rota responde 404 igual. Só
  `decide_professional_indication(text, boolean)` muda estado. O pgTAP lê o link três vezes e
  compara `ctid` e hash da linha.
- **Aceitar cria ou liga a ficha, sem dono.** A ficha sem responsável é a tabela
  `public.indicated_businesses` (por cidade; única por `(cidade, telefone)`): o módulo de prestador
  exige dono, e inventar um dono seria identidade falsa. Aceitar insere ou liga a ficha existente
  (`on conflict do nothing`) e **zera nome, telefone e digest da pendência**, que fica só com
  `business_id` e `accepted_at`. Recusar apaga a linha. Uma ficha que o operador removeu
  (`is_deleted`) continua removida: aceitar de novo não a ressuscita. A ficha entra na lista e no
  detalhe do Mercado como "Indicados pela vizinhança", sem pedido de serviço nem notas, e o
  telefone só sai por `get_indicated_business_phone` a membro da cidade (leitura direta da tabela
  não expõe `contact_phone` nem `created_at`).
- **O consentimento é do indicado, não de quem indicou.** Quem tem sessão e é o indicador não pode
  decidir a própria indicação (`42501`, `propria-indicacao`). **Risco residual aceito:** quem
  indica pode abrir o link em outra navegação sem sessão e aceitar por conta própria, porque o link
  é a única prova de posse do canal do indicado. Mitigação decidida para depois: confirmação do
  telefone por código (OTP) antes do aceite, no lote de verificação de contato. Até lá a ficha
  aceita é anônima de autoria e removível por "Assumir ou remover".
- **Sem supressão após a recusa.** Recusar apaga e não guarda nada, nem um "não me indique mais":
  guardar o telefone recusado seria reter o dado que o indicado acabou de recusar. O freio é de
  volume: no máximo 5 pendências por pessoa ao mesmo tempo (`54000`), serializadas por
  `pg_advisory_xact_lock`, e o veto de conta (`private.can_write_own_content`) vale para quem está
  suspenso ou em exclusão.
- **Purga de 14 dias.** `private.purge_stale_professional_indications()` apaga pendências com
  `created_at <= now() - 14 dias` e roda por `pg_cron` todo dia às 04:23 UTC
  (`bivaque-professional-indications-purge`, agendamento idempotente). A leitura já trata o vencido
  como inexistente, então o job só limpa o que ninguém mais alcança. Só `service_role` executa.
- **"Assumir ou remover" não revela dono.** `POST /api/app/negocios/[id]/assumir` exige sessão e
  Origin, vale para qualquer ficha visível e responde sempre `202 {recebido:true}`, com ou sem dono,
  visível ou não (ficha invisível é descartada em silêncio). O pedido vai para
  `private.business_claim_requests` (tipo `assumir`/`remover`, contato 3 a 120, mensagem até 500,
  um aberto por pessoa e ficha, no máximo 5 abertos por pessoa) com limite por IP (10 por hora). A
  fila só é lida por `service_role` (`list_business_claim_requests`). **Fica fora do lote:** a tela
  do operador que resolve a fila; o pedido fica registrado e a tela do operador é seguimento a abrir no quadro.
- **Limite por IP no link.** A prévia e a decisão do link têm limite de 30 por 10 minutos por IP,
  com chave HMAC do IP (nunca o IP cru) em `private.indicacao_limits`, usado só pela função que o
  `service_role` executa. Sem a chave de pepper em produção, sem cliente de serviço ou com erro do
  banco a rota **falha fechada** (503), nunca sem limite.
- **Superfície pública.** `GET/POST /api/app/indicacoes-profissionais/[token]` entra na superfície
  pública do proxy junto com `/app/entrar`; o POST ainda passa por `conferirPorta` (Origin e
  cabeçalho do app). As demais rotas (`indicacoes-profissionais`, `…/minhas/[id]`,
  `negocios/[id]/assumir`) exigem sessão e `conferirEscrita`. Limitação conhecida: o cliente
  nativo (Capacitor) ainda não distingue rota pública, então o link de indicação abre no navegador;
  o app de loja tratará isso quando o lote nativo chegar.
- **Dado de terceiro e logs.** Nenhuma rota nova escreve em `console`; o teste do lote falha se uma
  aparecer. Telefone e token não entram em log, em resposta de erro nem em evento de produto.
