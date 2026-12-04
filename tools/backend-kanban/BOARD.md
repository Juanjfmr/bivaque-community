# Bivaque — resumo operacional do MVP

<!-- Gerado por tools/backend-kanban/src/board.mjs. Não editar manualmente. -->

**Snapshot:** 2026-12-03

> docs/LANCAMENTO.md define o lançamento e o que é pronto; os cards LAN-* acompanham cada fase e jornada. O ADR-20261024-front-react-spa governa o app (apps/app) e a troca das telas antigas do apps/web. Documentos de agosto a outubro estão em docs/historico e não orientam trabalho. Código e provas atuais determinam entrega, sem apagar evidências ou criar outra fila.

**Mapa:** 333 frentes · 0 agora · 10 bloqueadas · 187 concluídas · 0 drifts

Para trabalho autônomo, rode `node tools/backend-kanban/src/board.mjs --next` e resolva um card por commit. Drift é evidência temporária; não é fechamento.

Use o ID abaixo com `node tools/backend-kanban/src/board.mjs --card <ID>` antes de planejar ou implementar.

## Agora

Nenhum card.

## Bloqueios

- **BLOCK-LEGAL-AI** · BLOCK · Governança LGPD para IA e terceiros — Revisão jurídica; Decisões do dono
- **COLD-001** · BLOCK · Negócios de Manaus: concluir oposição e validar a carga de produção — Concluir e testar a fila operacional pelo contrato COLD-001 e obter revisão independente e auditoria R3; Resolver e revalidar a exclusão de fotos e a sanitização dos WebPs da carga; Publicação pelo dono e confirmação do worker em produção antes da carga
- **BLOCK-MOBILE-RUNTIME** · P1 · Runtime iOS em device real — Android já provado no emulador — cmdline-tools + system-image + AVD ausentes (Android); Apple Developer Program + EAS credentials ausentes (iOS)
- **INFRA-CLI-SUPABASE-PC** · P1 · CLI do Supabase falha com EPERM no PC do dono e o banco local está fora de sincronia — O CLI do Supabase 2.107.0 (binário Bun) falha com EPERM ao abrir ou criar qualquer arquivo ou pasta: C:/Users/juana/.supabase/telemetry.json.tmp.* e também uma pasta pessoal temporária (HOME/USERPROFILE trocados), inclusive fora do sandbox. Quebra test:db, db:lint, migration list/up e status no PC do dono.; 22/11: decisão do coordenador (opção B): a prova de banco segue no CI com ci:full; nenhum binário baixado no PC e nenhuma mudança no Docker. Próximo passo concreto para desbloquear (opção A): com aval do dono para o download, apontar SUPABASE_CLI_BINARY_OVERRIDE para o supabase.exe Go oficial da última release 2.x anterior ao binário Bun, fora da pasta do repositório (sem o rótulo Low), repetir status e depois fazer o reset local exclusivo sem seed e o test:db.
- **OUTBOX-INVITE-RECIPIENTS** · P1 · Convites de comunidade e de evento enfileiram destinatário inválido — Prova de entrega de uma mensagem pela fila do app (outbox) em produção; depende da publicação do código atual pela branch producao (ato do dono). Canal Resend já provado no BLOCK-RESEND em 30/11.
- **BLOCK-AFFILIATION** · HOLD · Afiliação militar declarada — Governanca LGPD de terceiros (BLOCK-LEGAL-AI) — portao da EXPOSICAO do campo, agora com o tecnico resolvido
- **BLOCK-ASAAS** · HOLD · Marketplace pago / Asaas — CNPJ; Decisão operacional de cobrança
- **PIPELINE-REVISAO-E-PREVIEW** · P2 · Parecer automático do PR e preview Vercel legado — Vercel: Root Directory do preview legado e quota dos projetos — ato do dono.; Revisor automático do PR sem parecer — executor e credenciais são do repositório e da máquina do dono.
- **WEB-OG-METADATABASE** · P2 · OG da raiz resolve para localhost sem metadataBase — Dominio canonico de producao nao decidido; apps/web/.env.example nao possui variavel de URL publica
- **VERIF-EMAIL-FUNCIONAL** · P3 · Verificação extra pelo e-mail funcional .mil.br — ADR de verificação por e-mail funcional (R3) ainda não escrito; fica para depois do lançamento por decisão do dono em 30/11

## Drift aberto

Nenhum card.

## Triagem prioritária

- **APP-MEUS-CHAMADOS** · P1 · Meus chamados lê os chamados reais da pessoa
- **ENTRA-001** · P1 · Entrada enxuta: três passos, grupos opcionais e Comece no Bivaque
- **F09-B3-INSERT-DIRETO-DM** · P1 · Conversas: fechar o INSERT direto em dm_messages
- **LAN-PUSH** · P1 · Push no celular: token do aparelho, envio pelo outbox e abertura no destino certo
- **LOJA-DEF-ANDROID-POS-CODIGO** · P1 · Android: tela branca e 401 depois do código; navegador do sistema no login Google
- **LOJA-DEF-ENTRADA-MEMBRO** · P1 · Membro que entra por código fica na entrada em vez de ir ao Início
- **PROXY-SURFACE-RISK** · P1 · Superfície de escape do gate de rota documentada e reduzida
- **V1-005** · P1 · Mudança e relatos de negócio (R3)

## Comandos

```sh
node tools/backend-kanban/src/board.mjs --check
node tools/backend-kanban/src/board.mjs --write-summary
node tools/backend-kanban/src/board.mjs --next
node tools/backend-kanban/src/board.mjs --card MVP-02-AUTHZ
node tools/backend-kanban/src/board.mjs --search "service_role"
```
