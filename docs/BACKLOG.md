# Pendências

Extração do quadro em 2026-12-03; 82 cards abertos (após a limpeza de 2026-12-11; ver [LEGADO](LEGADO.md)).

## now

Nenhum card.

## next

### P1

- **HRN-005-RESSALVAS — HRN-005-RESSALVAS: merge-seguro lê o run errado e exige token no ambiente**: No primeiro uso real (17/11, PRs #264 e #269), o merge-seguro.mjs recusou os dois dizendo que o completo estava skipped: leu o run da abertura do PR (sem a label, completo pulado pelo gate) e não o run com ci:full no mesmo SHA, que estava verde. Dependências abertas: nenhuma.
- **LAN-F02 — F02 Início e busca ligados ao banco**: Escopo em docs/LANCAMENTO.md (F02). Dependências abertas: nenhuma.
- **LAN-F03 — F03 Criar: pergunta, publicação com foto, evento e anúncio**: Escopo em docs/LANCAMENTO.md (F03). Dependências abertas: nenhuma.
- **LAN-F06 — F06 Mercado e moradia ligados ao banco**: Escopo em docs/LANCAMENTO.md (F06). Dependências abertas: nenhuma.
- **LAN-F07 — F07 Negócios e serviços ligados ao banco**: Escopo em docs/LANCAMENTO.md (F07). Dependências abertas: nenhuma.
- **LAN-F08 — F08 Guia ligado ao banco**: Escopo em docs/LANCAMENTO.md (F08). Dependências abertas: RECON-030-GUIA-FOTOS (next).
- **LAN-F09 — F09 Conversas e avisos ligados ao banco**: Escopo em docs/LANCAMENTO.md (F09). Dependências abertas: OUTBOX-INVITE-RECIPIENTS (blocked).
- **LAN-F10 — F10 Você, família e conta ligados ao banco**: Escopo em docs/LANCAMENTO.md (F10). Dependências abertas: MVP-RETENTION-PURGE (next).
- **LAN-LOJA — Fase 7: app de loja em Capacitor pronto para envio**: Mesmo build do apps/app: Google pelo navegador do sistema, Apple nativo, sessão ao reabrir, câmera, links profundos. Dependências abertas: BLOCK-MOBILE-RUNTIME (blocked).
- **LAN-PROVA — Fase 7: prova final do app de loja e medição pós-lançamento**: Desde 23/11 a prova do web está no LAN-PROVA-WEB (o dono pausou a loja; o web vai primeiro). Dependências abertas: LAN-PROVA-WEB (next), LAN-LOJA (next).
- **LAN-PROVA-WEB — Prova final do lançamento do web e lista de ratificação**: Separado do LAN-PROVA em 23/11: o dono pausou a loja e o web vai primeiro. Dependências abertas: nenhuma.
- **PAINEL-SEGURANCA — Painel do operador: segundo fator, papéis e ficha de membro antes do beta**: Escolha do dono em 30/11: antes do beta o painel do operador exige segundo fator TOTP (aal2), ganha os papéis admin, moderador e suporte com tela de equipe, e ganha busca e ficha de membro com lista fechada de campos e registro de leitura. Dependências abertas: nenhuma.
- **PUSH-ENDURECER — Push: limites de inscrição, saída do app e provas negativas que faltaram**: Médios e baixos da auditoria R3 do PR #163 (11/11/2026). Dependências abertas: nenhuma.
- **RED-003 — Comunidade: R3 migration e pgTAP da matriz aprovada**: R3 em lotes autorizados pelo dono. Dependências abertas: nenhuma.

### P2

- **V2-FERRAMENTAS-PRESTADOR — Ferramentas para prestadores (v2)**: Estudo guardado em docs/produto/v2/catalogo-ferramentas-prestadores.md. Dependências abertas: o dono escolher as ferramentas e linha nova no LANCAMENTO.
- **ADR-CONVITE-EMAIL-EDITAVEL — ADRs: alinhar o e-mail do convite ao campo vazio e editável**: ADR-20261101:117 e ADR-20261022:47 ainda dizem que o e-mail do convite familiar vem preenchido e só de leitura; o contrato novo (RUN-135) quer campo vazio e editável com hint mascarado, porque a prévia sem sessão não devolve o destinatário do outbox. Dependências abertas: nenhuma.
- **CI-E2E-UPSTREAM-INSTAVEL — E2E da web antiga cai por resposta inválida do Supabase local no CI**: Em 02/11 o job Install, test, and build caiu duas vezes, em PRs que não tocam o código (#120 e #121), com [WebServer] An invalid response was received from the upstream server e The destination stream closed early. Dependências abertas: nenhuma.
- **ENTRADA-CONVITE-COMUNIDADE — Entrada: o link /invite/<token> perde o token**: O convite de comunidade agora leva /invite/<token> no e-mail (PR #193), mas /invite/<token> não está na superfície pública do proxy: sem sessão a pessoa vai para /login e a página redireciona a /app/entrar sem consumir o token (apps/web/app/(shell)/invite/[token]/page.tsx:51-66). Dependências abertas: nenhuma.
- **EVENTOS-UPDATE-ALCANCE-NO-BANCO — Alcance do encontro pode mudar por escrita direta no banco**: O organizador consegue mudar `locality_id` (e as outras colunas de alcance: `group_id`, `community_id`) do próprio encontro escrevendo direto no PostgREST, sem passar pela rota do app. Dependências abertas: nenhuma.
- **F09-B2-BLOQUEIO-E-CORRIDA — Conversas: provar o bloqueio e a corrida da RPC de envio**: A RPC send_conversation_message tem o ramo de conta bloqueada e a corrida do on conflict→reselect sem teste. Dependências abertas: F09-ENVIO-PELA-RPC (repo).
- **F09-B5-REPLAY-TEXTO-DIFERENTE — Conversas: decidir o replay com a mesma chave e texto diferente**: Replay com a mesma client_key e texto diferente devolve 201 com a mensagem antiga; soft-deleted idem. Dependências abertas: F09-ENVIO-PELA-RPC (repo).
- **F10-R3-FIXTURE-ESCOPO — Família: tirar a fixture de verification_outcomes do teste**: supabase/tests/family-invite-holder-only.sql:13-24 insere em private.verification_outcomes, tabela fora do allowed_paths do contrato do lote. Dependências abertas: nenhuma.
- **F10-R3-OUTBOX-RETENCAO — Família: o código do convite fica em claro no outbox**: O código do convite familiar fica em claro em public.outbox.payload. Dependências abertas: nenhuma.
- **F10-R3-SILENCIO-REAL — Família: provar o silêncio das recusas de verdade**: A lista de 10 frases recusadas no pgTAP é tautológica: compara as próprias constantes do arquivo. Dependências abertas: nenhuma.
- **GATE-LINT-BOARDJSON — board.json passou de 1 MiB e trava o lint do gate na main e no feat/lan-push**: O gate (biome check .) falha em todo o repositório desde que tools/backend-kanban/public/board.json cruzou 1,0 MiB (1,04 MiB na main, 1,05 MiB no branch). Dependências abertas: nenhuma.
- **GRUPOS-ADMIN-RESSALVAS — Administração de grupos no app: prova contra banco real e ressalvas da revisão do TROCA-003**: Restos da revisão de código, da auditoria de segurança e da 4ª revisão visual do PR #314 que ficaram fora do lote. Dependências abertas: nenhuma.
- **HRN-002 — Gravação do --apply via arquivo temporário e rename (ressalva M1 do HRN-001)**: Na ferramenta removida, board-apply.mjs gravava o board.json com writeFileSync direto: queda no meio da gravação (disco cheio, kill) deixava o JSON truncado. Dependências abertas: nenhuma.
- **HRN-003 — Provar o biome dentro da suíte do --apply (ressalva M2 do HRN-001)**: Nenhum teste da suíte executa o biome: o teste 'formato canônico do biome' só prova autoestabilidade do formatador. Dependências abertas: nenhuma.
- **MVP-RETENTION-PURGE — Expurgo de dados por prazo declarado**: Os Termos e PRIVACIDADE.md declaram prazos de retenção que hoje ninguém aplica: documento de verificação 7 dias, exclusão de conta 30 dias, remoção e suspensão grave 2 anos, conversa reservada e conteúdo ocultado 6 meses. Dependências abertas: nenhuma.
- **OPERADOR-EXCLUSAO-DOC-DECIDIDO — Excluir conta de operador falha se ele decidiu documento ainda retido**: private.verification_documents exige reviewed_by quando review_status <> 'pending' (20260815132000), mas a FK é on delete set null: apagar a conta do operador que decidiu um documento ainda retido viola o check e o Auth devolve 'Database error deleting user'. Dependências abertas: nenhuma.
- **RECON-030-GUIA-FOTOS — Guia: foto por referência (a prancha desenha cards com foto)**: A prancha 12 desenha os cards do guia com foto e o runtime não tem de onde tirá-la: medido em 16/09/2026, `arrival_guide_entries` não tem coluna de imagem (photo/image/banner = 0 linhas) e nenhuma tela do guia usa imagem. Dependências abertas: nenhuma.
- **SENHA-RESIDUOS-WEB — Textos e estilos que ainda falam de senha depois do RUN-187**: Achados fora da cerca do RUN-187 (PR #278) e da revisão independente: confirmar-email oferece link para /recuperar-senha; ficaram ~104 regras CSS órfãs .entrada-acesso* em apps/app/src/styles.css; a resposta da Ajuda diz 'chega na hora' e não 'chega no seu e-mail'; falta confirmar que quem criou a conta por Google/Apple entra pelo e-mail na mesma conta (vínculo de identidades no Supabase). Dependências abertas: nenhuma.

### P3

- **F07-CONTAGEM-ORDENACAO — F07: contagem real por aba e ordenacao por proximidade quando a API trouxer totais/data/distancia**: Follow-up do RUN-141 (PR #212): o resumo da API de negocios nao traz totais por secao, criadoEm nem distancia/coordenadas, entao a contagem por aba e a ordenacao 'Mais proximos' foram retiradas para nao inventar dado (a lista usa a ordem do servidor; contagem null). Dependências abertas: LAN-F07 (next).
- **F09-NOME-PRESTADOR-AVISO — F09: aviso de resposta a pedido mostra o nome do prestador (enriquecimento)**: Follow-up da troca F09 (LT-004, decisão D3): a caixa antiga de /notifications enriquecia a linha do aviso de resposta a pedido com o nome do prestador (serviceRequestReplyLabel, notifications/page.tsx:562-568). Dependências abertas: nenhuma.
- **F10-R3-HINT-CURTO — Família: a máscara do convite revela demais**: invitee_email_hint revela até 2 caracteres da parte local e 2 do domínio; com e-mails curtos a máscara quase não mascara. Dependências abertas: nenhuma.
- **OUTBOX-ASSUNTO-CRLF — Outbox: o assunto do convite de evento aceita CRLF**: event_title entra no assunto do e-mail sem sanitizar (apps/web/lib/outbox/adapters.ts:206-207) e um CRLF passa; hoje o payload só vai para o JSON da Resend e não há produtor, mas a ligação futura herda o furo. Dependências abertas: OUTBOX-INVITE-RECIPIENTS (blocked).
- **SEC-011-RESSALVAS — SEC-011-RESSALVAS: provar que a resposta do convite não carrega a mensagem do banco**: Ressalva da revisão e da auditoria do delta do SEC-011 (17/11): o teste da rota de convite familiar confere o status e a frase, mas não prova sozinho que a resposta está livre de campos extras com a mensagem do banco. Dependências abertas: nenhuma.
- **SEC-012-RESSALVAS — SEC-012-RESSALVAS: provas das ressalvas LOW do SEC-012 (convite por código no banco e no E2E)**: Reúne as ressalvas LOW dos dois pareceres da 2ª rodada do SEC-012 (revisão GLM e auditoria Qwen4 Max, 16/11), todas fora dos allowed_paths daquele lote. Dependências abertas: nenhuma.
- **SEC-013-RESSALVAS — SEC-013-RESSALVAS: residuais da localização aceitos para o lançamento**: Residuais registrados pela auditoria e pelo implementador do SEC-013, aceitos para o lançamento pelo coordenador em 16/11. Dependências abertas: nenhuma.
- **SEC-014-RESSALVAS — SEC-014-RESSALVAS: mensagem dedicada para conta suspensa na transferência**: Hoje a transferência recusada por suspensão mostra a frase segura comum de sessão expirada. Dependências abertas: nenhuma.

## blocked

### BLOCK

- **BLOCK-LEGAL-AI — Governança LGPD para IA e terceiros**: Antes de conteúdo comunitário sair para provedor externo, definir finalidade, base legal, retenção, redaction, audit trail e opt-out quando aplicável. Dependências abertas: nenhuma.
- **COLD-001 — Negócios de Manaus: concluir oposição e validar a carga de produção**: As fichas comunitárias seguem a emenda COLD-001 do ADR-20261130. Dependências abertas: nenhuma.

### P1

- **BLOCK-MOBILE-RUNTIME — Runtime iOS em device real — Android já provado no emulador**: A fundação MOB-000 já produz bundles Metro para Android e iOS (2.52/2.53 MB Hermes). Dependências abertas: nenhuma.
- **INFRA-CLI-SUPABASE-PC — CLI do Supabase falha com EPERM no PC do dono e o banco local está fora de sincronia**: Sem o CLI, nenhuma prova de banco local roda no PC (test:db, db:lint, migration up). Dependências abertas: nenhuma.
- **OUTBOX-INVITE-RECIPIENTS — Convites de comunidade e de evento enfileiram destinatário inválido**: Duas linhas de outbox não podem ser entregues. Dependências abertas: nenhuma.

### P2

- **PIPELINE-REVISAO-E-PREVIEW — Parecer automático do PR e preview Vercel legado**: Resíduo do APP-001 (PR #116): o revisor automático do repositório roda sem publicar parecer e o preview Vercel legado ficou com Root Directory ausente, com dois outros projetos sob quota do dono. Dependências abertas: nenhuma.
- **WEB-OG-METADATABASE — OG da raiz resolve para localhost sem metadataBase**: A página e o layout atuais não declaram openGraph nem metadataBase; conferir se ainda vale. Dependências abertas: nenhuma.

### P3

- **VERIF-EMAIL-FUNCIONAL — Verificação extra pelo e-mail funcional .mil.br**: Segunda via de verificação de militar, ao lado do Portal: código enviado ao e-mail funcional (@fab.mil.br, @eb.mil.br, @marinha.mil.br). Dependências abertas: nenhuma.

### HOLD

- **BLOCK-AFFILIATION — Afiliação militar declarada**: Força Armada e OM opcionais autodeclaradas foram autorizadas pelo responsável em 07/09 e o contrato técnico foi aprovado em 17/09 na ADR-20260908-perfil-campos-opcionais (D2: somente esses dois campos). Dependências abertas: nenhuma.
- **BLOCK-ASAAS — Marketplace pago / Asaas**: Alcance pago é entitlement separado e não pode alterar ranking orgânico; Vitrine Core continua independente deste bloqueio. Dependências abertas: nenhuma.

## repo

### P1

- **ENTRA-001 — Entrada enxuta: três passos, grupos opcionais e Comece no Bivaque**: Redesenho da entrada aprovado pelo dono em 22/11: conta com código em 6 caixas e termo em linha; vínculo com verificação animada numa tela só; cidade sugerida; grupos opcionais num carrossel; cartão 'Comece no Bivaque' no Início; referência de entrada no Mobbin. Dependências abertas: nenhuma.
- **F09-B3-INSERT-DIRETO-DM — Conversas: fechar o INSERT direto em dm_messages**: O grant select,insert em dm_messages para authenticated (20260802001500:97) permite INSERT direto que pula a transição do pedido e a idempotência. Dependências abertas: F09-ENVIO-PELA-RPC (repo).
- **LAN-PUSH — Push no celular: token do aparelho, envio pelo outbox e abertura no destino certo**: O push entra no lançamento (dono, 04/11). Dependências abertas: nenhuma.
- **LOJA-DEF-ANDROID-POS-CODIGO — Android: tela branca e 401 depois do código; navegador do sistema no login Google**: Achado pelo LOJA-006 no emulador Android (run 45088773294). Dependências abertas: nenhuma.
- **LOJA-DEF-ENTRADA-MEMBRO — Membro que entra por código fica na entrada em vez de ir ao Início**: Achado pelo LOJA-005 no emulador Android: o membro verificado do seed (membro-rio) entra pelo código de 6 números, a sessão é criada, mas a entrada segue para a etapa seguinte do cadastro, o PUT /api/app/entry/progress volta 409 (já tem vínculo) e o app fica em /app/entrar sem chegar ao Início. Dependências abertas: nenhuma.
- **PROXY-SURFACE-RISK — Superfície de escape do gate de rota documentada e reduzida**: O inventário da etapa W00 registrou três caminhos que contornam o gate de rota, para decisão consciente e não por descuido. Dependências abertas: nenhuma.

### P2

- **AUTHZ-007 — AUTHZ-007: veto de suspensão na página de negócio e no pedido de serviço**: Achado M2 do security-auditor no lote AUTHZ-006: create_member_business_page e update_member_business_page (definer) e as policies de provider_profiles, provider_catalog_items e provider_portfolio_photos não olham suspensão nem exclusão pedida; create_service_request só veta exclusão pedida. Dependências abertas: nenhuma.
- **AVATAR-FOTO-APP — Pos-lancamento: foto de avatar no app (porta de upload)**: O RUN-172 aposentou a PORTA DE UPLOAD que vivia em /profile/editar (avatar-section/avatar-actions), por decisao do ADR-20261116: o app e iniciais por regua e nenhuma linha do lancamento pede foto. Dependências abertas: nenhuma.
- **CI-REVIEW-EXECUTION — Revisão automática DeepSeek encerra com is_error sem parecer**: No PR #129 o serviço de revisão inicializou, encerrou em uma interação com is_error:true e não produziu parecer. Dependências abertas: nenhuma.
- **CI-TYPES-DRIFT-HAND-EDIT — Check de drift de tipos contradiz a edicao a mao documentada**: O pull-request-ci.yml regenera supabase/database.generated.ts e exige git diff --exit-code. Dependências abertas: nenhuma.
- **F04-RESSALVAS — F04 Comunidade: ressalvas da revisão e da auditoria**: Ressalvas do RUN-014 (F04) integrado pelo PR #140 sem bloquear a integração. Dependências abertas: nenhuma.
- **F09-ENVIO-PELA-RPC — F09: envio de resposta pela RPC e achados baixos da revisão Qwen**: A rota POST /api/app/conversas/[id]/mensagens chama send_conversation_message; conferir se ainda vale. Dependências abertas: nenhuma.
- **F10-R3-HELPER-ENUMERACAO — Família: helpers de família consultáveis por qualquer authenticado**: is_verified_holder e has_accepted_family têm execute para authenticated e respondem sobre o id de outra pessoa (oráculo de enumeração). Dependências abertas: nenhuma.
- **MERCADO-BAZAR-MUDANCA — Bazar de mudança: os desapegos de quem está saindo da cidade, agrupados**: Referência: Bazar da Vila (bazardavila.app.br, visto em 04/11), app só de desapego para famílias de vilas militares, com 3 bazares abertos em Manaus. Dependências abertas: LAN-F06 (next).
- **REC-SAVES-SOFT-DELETED — recommendation_saves_insert_own nao checa is_deleted do alvo: seguir pergunta excluida e aceito**: Achado pre-existente F2 da revisao independente do RUN-178 (mesma lente que checou a policy nova): a policy de INSERT em recommendation_saves aceita salvar (seguir) uma recommendation_request com is_deleted=true — a exclusao e soft, e o buraco nao e da origem dupla (existe desde as perguntas de cidade so). Dependências abertas: nenhuma.
- **SUSP-APAGAR-CONTEUDO — Conta suspensa pede no app para apagar o próprio conteúdo e a moderação aprova**: Decisão do dono em 18/11 na ratificação do ADR-20261118: com a escrita congelada pelo AUTHZ-001, a pessoa suspensa sem prazo pode pedir no app a remoção do próprio conteúdo, e a moderação aprova. Dependências abertas: nenhuma.
- **TEST-PUSH-ANDROID-INSTAVEL — Teste do push Android falha sob carga no gate completo**: tests/unit/push/android.test.ts (PUSH-001, #326) usa timeout de 100 ms contra o servidor falso local, com assinatura RSA no mesmo turno. Dependências abertas: nenhuma.
- **V1-005-FILTRO-OCULTOS-NO-BANCO — Negócios ocultos por relato: filtrar no banco, sem lista de ids na URL**: A listagem de negócios pede hidden_provider_ids() e tira os ocultos com not.in na URL, com teto defensivo de 200 ids (os mais recentes) e aviso de métrica. Dependências abertas: nenhuma.

### P3

- **AVATAR-LIMITE — Limite por usuário no envio da foto de perfil**: Achado LOW do security-auditor na prova final do web (30/11): POST /api/app/voce/avatar não tem limite por usuário e aceita conta não verificada; cada chamada decodifica até 25 MP no sharp (sanitize-image), gastando CPU e memória do runtime. Dependências abertas: nenhuma.
- **BLOQUEIO-AVISOS-RESTOS — Bloqueio nos avisos: ressalvas LOW do F09-002**: Ressalvas LOW do security-auditor no PR #291. Dependências abertas: nenhuma.
- **ENDURECE-C — Endurecimento web C (pós-lançamento): service worker, manifest e ajustes baixos**: Parte C da auditoria Modern Web Guidance do Antigravity (18/11): melhorias sem risco de lançamento. Dependências abertas: nenhuma.
- **F02-RESSALVAS — F02 Início e busca: ressalvas da auditoria e vazios do banco**: Ressalvas do RUN-012 (F02) que não bloquearam a integração. Dependências abertas: nenhuma.
- **F03-RESSALVAS — F03: ressalvas da revisão e da auditoria do RUN-015**: Ressalvas do RUN-015 (F03) integrado pelo PR #145 (f9492a1d) sem bloquear a integração. Dependências abertas: nenhuma.
- **F07-PAINEL-CIVIL-APP — Portar o painel do prestador civil (shell /prestador) para o app — exceção documentada do lançamento**: Decisão registrada no RUN-177 (mandato: o agente decide e nomeia o custo): no lançamento, o prestador CIVIL gerencia fila/resposta/ficha/atendimento/conta pelo shell web (provider)/prestador, que o proxy tranca para contas provider e a fase 6 NÃO varre (não é rota de membro). Dependências abertas: nenhuma.
- **F07-RESSALVAS-REVISAO — F07 ressalvas da revisão e da auditoria do RUN-010**: Ressalvas baixas e médias da revisão e da auditoria de segurança do RUN-010 (LAN-F07). Dependências abertas: nenhuma.
- **F10-RESSALVAS — F10: ressalvas da revisão e da auditoria do RUN-016**: Ressalvas do RUN-016 (F10) integrado pelo PR #143 sem bloquear a integração. Dependências abertas: nenhuma.
- **HUMHUB-DEPOIS-DO-LANCAMENTO — Recursos inspirados no HumHub para depois do lançamento**: ADR-20261107: itens avaliados e deixados para depois do lançamento. Dependências abertas: nenhuma.
- **LOC-MAPA-POS-LANCAMENTO — Infraestrutura de mapa: aprovar ADR-20261016 (proposed) + biblioteca + privacidade do tile**: Saiu do lançamento por decisão registrada (ADR-20261116 §4, linha na RATIFICACAO): a exigência literal do LANCAMENTO (F06: 'endereço exato ou aproximado por escolha') foi entregue em texto; mapa exige aprovar o ADR-20261016-mapa-de-bairros (ainda proposed, critic pendente), escolher fonte de tiles com política de privacidade (sem biblioteca hoje no repo) e desenhar a tela contra a régua. Dependências abertas: nenhuma.
- **RLS-RESSALVAS-RUN017 — RUN-017: ressalvas de RLS, grants e telas da revisão de segurança**: Ressalvas aceitas na integração do RUN-017 (PR #144, fea99058), sem bloquear a integração. Dependências abertas: nenhuma.
- **SEC-FAMILIA-RENOVACAO — Revogação própria da família de renovação no reuso**: O GoTrue recusa o token de renovação reusado fora da janela, mas mantém válidos os descendentes (medido no CI do PR #317, run 44908862984: R2 renovado direto no GoTrue devolve 200). Dependências abertas: nenhuma.
- **SESSAO-COOKIES-WEAKMAP — exigirSessao só registra cookies no WeakMap quando o array já vem preenchido**: Causa-raiz achada no RUN-157: exigirSessao registra cookiesParaGravar no WeakMap cookiesDaRequisicao só quando o array já é não-vazio no momento da resolução (rota-do-app.ts:195,225, condição length>0). Dependências abertas: nenhuma.
- **V1-005-EDITAR-MUDANCA — Editar mês, escolha de localização e endereço de um desapego de Mudança no app**: O anúncio de Mudança nasce com mês MM/AAAA, escolha exata ou aproximada e endereço só na escolha exata, mas depois de publicado o app não deixa editar essas três coisas. Dependências abertas: nenhuma.
- **V1-005-FAMILIA-PRECALCULADA — Operador: pré-calcular a família para o teto e a duplicata de relatos**: O teto de 5 relatos por dia por família e a duplicata por negócio resolvem private.family_key (até 8 níveis de vínculo) para cada relato recente a cada INSERT. Dependências abertas: nenhuma.
- **CLUBES-MILITARES — Área do sócio dos clubes militares (pós-lançamento)**: Design aprovado pelo dono em 23/12, guardado em docs/produto/F13-clubes.md e docs/produto/clubes. Dependências abertas: linha nova no LANCAMENTO, regras conferidas com um clube real e desenho da gestão e da portaria.
- **BIVAQUE-VILAS — Área do morador das vilas militares (v3)**: Protótipo guardado em docs/produto/F14-vilas.md e docs/produto/vilas; o dono definiu em 24/12 que é da v3. Dependências abertas: linha nova no LANCAMENTO, regras conferidas com uma vila real e desenho da portaria e da administração.

## Para o primeiro lote da nova interface (herdado da limpeza)

- **Rede de segurança do RUN-188**: ao perder a sessão fora do "Sair", chamar `sairDoAparelho()` (`apps/app/lib/dados/push.ts`) para apagar a inscrição de push do aparelho (ADR-20261107-push-no-aparelho, item 2). A lógica morava na Casca.tsx removida; a função segue em `lib/dados/push.ts`.
- **Guarda da entrada**: recriar "o caminho real da entrada não importa o servidor simulado" (antigo `tests/scope/entrada-sem-simulado.test.mjs`).
- **BLOCK-AFFILIATION na interface**: recriar a checagem de interface (Força e OM nunca visíveis a outros membros) nos E2E da nova interface.
- **Portão de sessão da casca**: `/app/*` sem sessão encaminha para a entrada com `?redirect=` (antes provado em `tests/e2e/account-deletion-ui.spec.ts`, depois da exclusão de conta).
- **Painel do operador no Design System (Base UI)**: ao terminar, a catraca (`tests/scope/catraca-do-legado.test.mjs`) chega a zero e HeroUI e lucide-react saem.
