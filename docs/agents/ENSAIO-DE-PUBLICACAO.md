# Ensaio de publicação — histórico e bloqueio atual

Preparado em 12/11/2026 sobre a `main` `79eedadb`. Publicar é ato do dono
([LANCAMENTO.md](../LANCAMENTO.md), "Atos que só o dono pode fazer"); este roteiro diz o que
conferir antes, a ordem dos passos e o que fica sem funcionar.

## Onde está a produção hoje

- O site no ar roda o commit `e0c9a06fd` de 30/11/2026, presente no histórico da `main`. Essa é a referência para republicar o site atual.
- A branch `producao` foi apagada em 01/12/2026. A `main` atual mostra `/app` em reconstrução; publicá-la tiraria o site atual do ar. Não crie `producao` a partir da `main` até as telas novas estarem prontas e o dono autorizar.
- O `vercel.json` desliga o deploy automático da `main`. Push em `producao` dispara `.github/workflows/deploy-migrations.yml`.
- Os dados de migrações e variáveis abaixo registram o ensaio de 12/11; não representam uma conferência atual da produção.

## O que precisa estar certo antes

### 1. Migrações (bloqueante, corrigido no repositório antes do ensaio)

- Nenhuma das 38 apaga tabela, apaga coluna ou muda tipo; os `delete` estão dentro de funções
  (exclusão de conta, limpeza do limitador) e não rodam na hora da migração.
- **6 delas têm data anterior à última já aplicada** (`20261024090000`), porque entraram depois com
  a linha do app: `20261023100000` a `20261023120000`. O `supabase db push` recusa migração fora de
  ordem sem `--include-all`; por isso o workflow de publicação usa `--include-all`.
- Ensaio da ordem real (workflow `ensaio-migracoes.yml`, banco local **sem seed**, como produção):
  as 38 pendentes aplicam sem erro na ordem de produção, o pgTAP e o `db:lint` passam no resultado,
  e o esquema obtido pela ordem real é **idêntico** ao de um banco criado do zero. **Resultado:
  verde** no commit `d195b123` (12/11/2026); o `deploy-migrations.yml` ganhou `--include-all`.

### 2. Variáveis de ambiente na Vercel (Production)

Conferir no painel da Vercel, ambiente Production. Nomes apenas; os valores são do dono.

| Variável | Sem ela | Situação |
|---|---|---|
| `BIVAQUE_APP_ORIGINS` = `https://bivaque.app` (e `https://www.bivaque.app` se existir) | **toda escrita do app novo é recusada (403)**: a allowlist de origem só tem os endereços locais | nova desde 01/11 |
| `BIVAQUE_LIMITER_PEPPER` (segredo longo e aleatório, só do servidor) | **entrada por código responde 503** em produção | nova desde 01/11 |
| `GOOGLE_MAPS_API_KEY` | a geocodificação do CEP fica só na BrasilAPI (reserva desligada) | nova, opcional |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` | o servidor não sobe | já existiam |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | avisos por e-mail não saem (o outbox acumula) | já existiam; depende de BLOCK-RESEND |
| `PORTAL_DADOS_API_KEY` | verificação pelo CPF cai na revisão manual | já existia |
| `OUTBOX_WORKER_SECRET`, `RECONCILE_WORKER_SECRET`, `ACCOUNT_DELETION_WORKER_SECRET` | os workers recusam a chamada | já existiam |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SENTRY_DSN` | limite de taxa e monitoramento degradados | já existiam |

`BIVAQUE_AUTH_BYPASS`, `RLS_PROBE_EMAIL` e `RLS_PROBE_PASSWORD` são de teste e **não** devem existir
em Production.

### 3. Supabase de produção (painel do Supabase)

- **Backup antes de tudo:** confirmar um backup recente (ou PITR) do projeto de produção. As
  migrações não têm volta automática.
- **Auth → URL Configuration:** `Site URL` = `https://bivaque.app` e redirecionamentos permitidos
  incluindo `https://bivaque.app/app/**` (o login do app novo volta para `/app`).
- **Auth → E-mail:** a entrada é por código no e-mail. Sem SMTP próprio (Resend, BLOCK-RESEND), o
  e-mail padrão do Supabase tem limite baixo por hora — serve para o ensaio, não para abertura.
- **Google/Apple:** sem os provedores configurados em produção, só a entrada por código funciona.

## Ordem dos passos (dono)

Só com as telas novas prontas e a autorização do dono. O site atual é o commit `e0c9a06fd`.

1. Fazer o backup do banco de produção.
2. Na Vercel, conferir as variáveis da seção 2 (no mínimo `BIVAQUE_APP_ORIGINS` e
   `BIVAQUE_LIMITER_PEPPER`).
3. Criar a branch `producao` apontando para o commit aprovado pelo dono, já com as telas novas:
   `git push origin <commit>:refs/heads/producao`. O push dispara *Deploy migrations*: gate completo e
   depois `supabase db push` no projeto de produção.
4. Esperar o workflow ficar verde. Se o job de migrações falhar, **não** seguir: a produção continua
   no código atual e o erro volta para o agente.
5. Na Vercel, conferir se a **Production Branch** é `producao` e promover o deploy de
   `producao`. Fazer o passo 5 depois do 4 evita código novo rodando contra o banco antigo.
6. Teste no celular (marco do dono): entrar por código, abrir `/inicio` (deve cair em `/app/inicio`),
   publicar uma pergunta, abrir Mercado e Conversas.

Entre os passos 4 e 5 o código antigo roda sobre o banco já migrado. As migrações são aditivas,
mas funções foram substituídas; fazer o ensaio num horário de pouco uso.

## O que fica sem funcionar no ensaio

- Push no celular (LAN-PUSH ainda não feito; chaves FCM/APNs são do dono).
- E-mail transacional em volume (BLOCK-RESEND).
- Entrada por Google e Apple, se os provedores não estiverem configurados em produção.
- As jornadas ainda abertas no quadro (F02, F03, F06, F07, F08, F09, F10) aparecem como estão na
  `main`: ligadas ao banco, com as correções da revisão às cegas ainda em andamento.

## Volta

- Código: na Vercel, *Instant Rollback* para o deploy do commit `e0c9a06fd` (30/11).
- Banco: só pelo backup do passo 1. Por isso o backup vem antes de tudo.
