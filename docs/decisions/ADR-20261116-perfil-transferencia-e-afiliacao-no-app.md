# ADR-20261116 — perfil no app: transferência de cidade e afiliação privada

- Status: Aceito por delegação — aguarda ratificação do dono (16/11/2026, lote RUN-170/F10)

Situação hoje: Vigente quanto à privacidade e transferência. Existe porta de upload de avatar; a interface está em reconstrução.
- Decisor: agente coordenador (mandato de 02/11); revisão independente e parecer de segurança registrados no card no fechamento
- Lotes afetados: F10 (troca do /profile próprio + editar), fase 6

## Decisão

A transferência segue o [ADR de 25/09](ADR-20260925-consulta-outra-cidade.md). Força e OM são opcionais e privadas por padrão, conforme o [ADR de campos opcionais](ADR-20260908-perfil-campos-opcionais.md).

1. Transferência: padrão de 30 dias, teto de 180 dias. A API `POST /api/app/voce/cidade` chama o RPC
   existente com o cliente da sessão; validação é o módulo compartilhado `lib/locality/move-city.ts`
   (a mesma que a action web chama); UI no Você com estado "de saída até <data>" e bloqueio
   enquanto houver `leaving`. Não se porta "desfazer" — não existe como produto em lugar nenhum
   (`reverse_locality_transfer` permanece hatch de suporte, service_role).

   O CTA ‘Vou me mudar para cá’ e `/profile?mudar=<id>` levam a `/app/voce?mudar=<id>`; o Você lê a query e pré-seleciona o destino.

2. Afiliação portada **privada por construção**: `GET/PUT /api/app/voce/afiliacao` gravam
   `is_visible = false` sempre; a pessoa lê e apaga as próprias linhas (RLS de dono). O **toggle
   "Exibir" é aposentado** com a tela web — nenhuma outra pessoa nunca viu esses dados pelo app, e
   remover o toggle remove a única porta que podia ligar a visibilidade. Se o dono quiser
   visibilidade no futuro, é decisão nova com consumidores novos.

   A emenda ao contrato de privacidade que aposenta o toggle é submetida ao dono para ratificação ou reversão no marco.

   **Decisão histórica sobre avatar:** a porta de upload de foto sairia com a tela web, preservando a leitura dos objetos existentes; um card pós-lançamento registraria sua volta ao app. Hoje existe porta de upload no app.

## Emenda de 16/11/2026 (SEC-014, auditoria independente de 16/11)

A auditoria do `security-auditor` sobre `2bb231d8` (escopo 2 do lote 2b) achou duas lacunas
pré-existentes que este ADR precisa cobrir, porque é ele que declara a afiliação privada e a
transferência portada:

1. **A1 (MEDIUM) — `public.profile_affiliations_for` segue chamável pela Data API.** A função é
   SECURITY DEFINER com `execute` para `authenticated`: qualquer membro da mesma cidade lê, por alvo,
   as linhas `is_visible = true` que o titular marcou no período do toggle web (09/09 a 16/11). A
   decisão deste ADR é que exibir Força/OM a terceiros está fora do lançamento, então a porta fecha:
   migration `20261116224929` revoga `execute` de `public`, `anon` e `authenticated`, sem tocar em
   linha nenhuma nem em `is_visible`. **Reabrir é decisão do BLOCK-AFFILIATION** (governança LGPD de
   terceiros), com `grant execute to authenticated` — não é decisão de tela, e a função fica de pé
   com corpo e vetos intactos para esse dia.
2. **A2 (LOW) — `declare_locality_transfer` não vetava estado de conta.** Suspensa (token válido por
   até 1h) ou com exclusão pedida, a pessoa declarava a transferência e ganhava vínculo `current` na
   cidade de destino. Migration `20261116224936` acrescenta os dois vetos em
   `private.account_unavailable` — o mesmo predicado da RPC de afiliação, que também respeita
   suspensão vencida — recusando com `42501` e a frase segura que a porta já usa (`sessao-expirada`
   em `lib/locality/move-city.ts`, a mesma da porta de afiliação). A regra de quem pode se transferir
   para qual cidade e a atomicidade da função não mudam.
