import { ESTADOS_ANTIGOS_DA_ENTRADA } from "@bivaque/contracts/entrada"
import { withSentryConfig } from "@sentry/nextjs"
import type { NextConfig } from "next"
import { cspDoApp } from "./lib/security/csp"

// Telas antigas de entrada da web (ENTRADA-WEB-ANTIGA). Os caminhos são exatos,
// salvo a subárvore de onboarding. A lista não inclui `/conta-apagada`,
// `/prestador-convite`, `/privacidade`, `/ajuda` nem `/consent`: esses seguem
// públicos ou têm fluxo próprio (ADR-20261022-entrada-do-prototipo). `/convite`
// tem regra própria logo abaixo da lista, porque leva o código (SEC-017).
// Também ficam de fora `/auth/confirmar-email` e `/auth/callback-error`: são o
// caminho de falha dos links de e-mail e do OAuth (redirect-plan.ts) e têm tela
// própria, com o painel de reenvio e a mensagem de falha.
const ENTRADA_ANTIGA: readonly string[] = [
  "/login",
  "/signup",
  "/recuperar-senha",
  "/nova-senha",
  "/onboarding",
  "/onboarding/:caminho*",
]

const ENTRADA_DO_APP = "/app/entrar"

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@bivaque/contracts", "@bivaque/domain"],
  typedRoutes: true,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Publicação conjunta (SPA ADR §8): o app é servido em `/app` pelo mesmo
  // domínio da web. Arquivos do build (`/app/assets`, `/app/fonts`, …) são
  // servidos direto do `public`; endereço sem arquivo cai no `index.html` do
  // app, que resolve a rota pelo próprio roteador. `/api` e `/auth` nunca são
  // capturados por estas regras. Arquivo do build que não existe responde 404:
  // o `index.html` no lugar dele ficaria guardado por um ano (ver `headers`).
  async rewrites() {
    return [
      { source: "/app", destination: "/app/index.html" },
      { source: "/app/:caminho((?!assets/).*)", destination: "/app/index.html" },
    ]
  },
  // SEC-007: nenhuma resposta do Next (páginas, rotas /api e o app em /app) pode
  // ser embutida em outro site. `frame-ancestors 'none'` é a regra moderna e o
  // `X-Frame-Options: DENY` cobre navegador que ainda não a lê. Sem isso, um site
  // de terceiro podia emoldurar a tela de entrada e fazer a pessoa clicar às
  // cegas (clickjacking). As regras de /app e /api já ficam cobertas: os
  // cabeçalhos são avaliados antes do sistema de arquivos.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" },
        ],
      },
      {
        source: "/api/sw",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; connect-src 'self'; frame-ancestors 'none'",
          },
        ],
      },
      {
        source: "/api/app/resumo/descadastro",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
          },
        ],
      },
      {
        source: "/app/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: cspDoApp(),
          },
        ],
      },
      // Os arquivos do build do app têm o hash no nome e nunca mudam. Sem esta
      // regra o Next serve `public/` com `max-age=0`, e o navegador pede o arquivo
      // de ícones de novo a cada ícone que aparece: sem internet, eles somem.
      {
        source: "/app/assets/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ]
  },
  // ENTRADA-WEB-ANTIGA (ADR-20261105-entrada-enxuta-e-r3-sem-parada): as telas
  // antigas de entrada da web saem e a porta do app (`/app/entrar`) é a única
  // entrada. Redirect de configuração roda antes do proxy e do sistema de
  // arquivos, então o endereço antigo nem chega ao portão. Temporário (307): a
  // rota pode voltar se o uso real pedir. `/consent` e `/auth/callback` ficam
  // fora de propósito: o aceite do Google e a troca do código dependem deles.
  async redirects() {
    // /login?redirect=X (o proxy manda para cá quem não tem sessão) precisa levar
    // o destino de retorno. Esta regra vem antes da genérica: o Next aplica a
    // primeira que casa, e a genérica descartaria a query.
    return [
      // Painel antigo do operador (2026-12-25): tudo virou `/painel`. Cada caso mantém o id;
      // o acesso continua decidido pelo layout do painel (operador com segundo fator).
      {
        source: "/admissions/document/:id",
        destination: "/painel/documento/:id",
        permanent: false,
      },
      { source: "/admissions/:id", destination: "/painel/verification/:id", permanent: false },
      { source: "/reports/:id", destination: "/painel/report/:id", permanent: false },
      { source: "/support-tickets/:id", destination: "/painel/support/:id", permanent: false },
      {
        source: "/business-suggestions/:id",
        destination: "/painel/business_suggestion/:id",
        permanent: false,
      },
      {
        source: "/suspensions",
        has: [{ type: "query", key: "membro", value: "(?<membro>[0-9a-fA-F-]{36})" }],
        destination: "/painel/membros/:membro",
        permanent: false,
      },
      { source: "/suspensions", destination: "/painel/membros", permanent: false },
      ...[
        "/admissions",
        "/arrivals",
        "/business-requests",
        "/business-suggestions",
        "/guide-queue",
        "/operator-actions",
        "/reports",
        "/support-tickets",
      ].map((source) => ({ source, destination: "/painel", permanent: false })),
      // N-2: o endereço antigo de um passo retirado cai no passo equivalente,
      // no mesmo salto, antes do rewrite que serve o app. A query segue pelo
      // Next; `retornoValido`, no app, recusa um `?redirect=` externo.
      ...Object.entries(ESTADOS_ANTIGOS_DA_ENTRADA).map(([estado, passo]) => ({
        source: `${ENTRADA_DO_APP}/${estado}`,
        destination: `${ENTRADA_DO_APP}/${passo}`,
        permanent: false,
      })),
      {
        source: "/login",
        has: [{ type: "query", key: "redirect", value: "(?<destino>.+)" }],
        destination: `${ENTRADA_DO_APP}?redirect=:destino`,
        permanent: false,
      },
      // /landing nunca foi página; quem digita o endereço cai em `/`.
      // ADR-20261110-superficie-publica-do-proxy.
      { source: "/landing", destination: "/", permanent: false },
      ...ENTRADA_ANTIGA.map((source) => ({
        source,
        destination: ENTRADA_DO_APP,
        permanent: false,
      })),
      // SEC-017 (ADR-20261118-convite-familiar-so-no-app): a tela antiga do
      // convite de familiar pedia senha e usava o cliente de serviço. O aceite é
      // da porta do app, sem senha e sem CPF, e o link do e-mail já é
      // `/app/entrar?convite=`. O link antigo `/convite?codigo=` leva o código
      // para a porta; sem código (ou `?legado=1`) cai na porta crua. Exato:
      // `/convite/x` nunca existiu e segue o portão do proxy.
      {
        source: "/convite",
        has: [{ type: "query", key: "codigo", value: "(?<codigo>.+)" }],
        destination: `${ENTRADA_DO_APP}?convite=:codigo`,
        permanent: false,
      },
      { source: "/convite", destination: ENTRADA_DO_APP, permanent: false },
      // LAN-TROCA fase 2 (TROCA-005): as denúncias do membro, a área do
      // prestador e o convite de prestador saem do site e viram telas do app.
      // O ID e o token seguem no destino; o destino é sempre uma tela que já
      // existe em `apps/app` (nada de segundo salto).
      //
      // `/denuncias/nova?tipo=&id=` (e `/denuncias?tipo=&id=`) é a versão
      // endereçável do diálogo de denúncia (spec C10): as duas capturas viram o `?denunciar=<tipo>:<id>`
      // que a Ajuda do app já lê.
      {
        source: "/denuncias/nova",
        has: [
          { type: "query", key: "tipo", value: "(?<tipo>[a-z_]+)" },
          {
            type: "query",
            key: "id",
            value:
              "(?<alvo>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})",
          },
        ],
        destination: "/app/ajuda?aba=denuncias&denunciar=:tipo::alvo",
        permanent: false,
      },
      {
        source: "/denuncias",
        has: [
          { type: "query", key: "tipo", value: "(?<tipo>[a-z_]+)" },
          {
            type: "query",
            key: "id",
            value:
              "(?<alvo>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})",
          },
        ],
        destination: "/app/ajuda?aba=denuncias&denunciar=:tipo::alvo",
        permanent: false,
      },
      {
        source: "/denuncias/nova",
        destination: "/app/ajuda?aba=denuncias",
        permanent: false,
      },
      {
        source: "/denuncias/:id((?!nova/?$)[^/]+)",
        destination: "/app/ajuda?aba=denuncias&denuncia=:id",
        permanent: false,
      },
      {
        source: "/denuncias/:demais*",
        destination: "/app/ajuda?aba=denuncias",
        permanent: false,
      },
      {
        source: "/prestador/pedidos/:id",
        destination: "/app/meu-negocio?aba=pedidos&pedido=:id",
        permanent: false,
      },
      {
        source: "/prestador-convite/:token",
        destination: `${ENTRADA_DO_APP}?prestador=:token`,
        permanent: false,
      },
      // LAN-TROCA fase 1: só as jornadas autorizadas. A query segue pelo Next;
      // conversation UUID escolhe o detalhe antes da regra genérica da caixa.
      {
        source: "/messages",
        has: [
          {
            type: "query",
            key: "conversation",
            value:
              "(?<conversa>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})",
          },
        ],
        destination: "/app/conversa/:conversa",
        permanent: false,
      },
      {
        source: "/community",
        has: [
          {
            type: "query",
            key: "post",
            value:
              "(?<post>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})",
          },
        ],
        destination: "/app/publicacao/:post",
        permanent: false,
      },
      {
        source: "/recommendations",
        has: [
          {
            type: "query",
            key: "focus",
            value:
              "(?<pergunta>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})",
          },
        ],
        destination: "/app/pergunta/:pergunta",
        permanent: false,
      },
      {
        source: "/recommendations",
        has: [{ type: "query", key: "aba", value: "saved" }],
        destination: "/app/salvos",
        permanent: false,
      },
      {
        source: "/recommendations",
        has: [{ type: "query", key: "pedir", value: "1" }],
        destination: "/app/comunidade",
        permanent: false,
      },
      ...(
        [
          // TROCA-004: a vila sai (redesenho §3.4) — o membro não indica prestador
          // (§6) e o painel de quem administrava a vila não existe mais. O `:id` do
          // Next casa um segmento só, então os caminhos abaixo têm regra própria; ela
          // vem antes de `/communities/:id` para o destino ser determinístico. A query
          // segue pelo Next, como nas demais.
          ["/communities/:id/indicar-prestador", "/app/negocios"],
          ["/communities/:id/admin", "/app/comunidade"],
          ["/communities/:id/admin/:demais*", "/app/comunidade"],
          ["/communities/:id/invite", "/app/comunidade"],
          ["/invite/:token", "/app/comunidade"],
          ["/gerir-comunidades", "/app/comunidade"],
          ["/communities", "/app/comunidade"],
          ["/communities/:id", "/app/comunidade"],
          ["/community", "/app/comunidade"],
          ["/indicacoes", "/app/comunidade"],
          ["/recommendations", "/app/comunidade"],
          ["/groups/:id", "/app/grupo/:id"],
          ["/groups", "/app/comunidade"],
          ["/indicacoes/:id", "/app/pergunta/:id"],
          ["/messages", "/app/conversas"],
          ["/messages/:id", "/app/conversa/:id"],
          ["/mercado", "/app/mercado"],
          // NAV-002: o Mercado tem um endereço só e a aba vive na busca; o link
          // antigo leva direto ao destino final, num salto (o app não
          // redireciona o que já é canônico).
          ["/imoveis", "/app/mercado?aba=imoveis"],
          ["/meus-anuncios", "/app/meus-anuncios"],
          // F08: a lista, o verbete e o acompanhamento de correção são do app.
          // As regras de dois segmentos vêm antes da exata.
          ["/guide/sugerir", "/app/guia"],
          ["/guide/:id/correcao", "/app/guia/:id"],
          ["/guide/:id((?!sugerir/?$)[^/]+)", "/app/guia/:id"],
          ["/guide", "/app/guia"],
          // As páginas estáticas continuam na web.
          // F06 resíduo: criar e editar desapego saem com a troca. O app cria
          // pela folha do Criar (não há `/app/mercado/novo`) e edita dentro do
          // anúncio, então os destinos são a lista e o anúncio. As duas regras
          // vêm antes de `:id` porque o Next aplica a primeira que casa, e o
          // lookahead impede que "novo" vire id. Na regra de editar o `$` não
          // fecha (há "/editar" atrás), então o bloqueio é de "novo/" — sem ele,
          // `/mercado/novo/editar` viraria o anúncio "novo".
          // RUN-164: criar e editar imóvel seguem o mesmo molde — a folha do
          // app publica e o gerenciar edita. RUN-169: a lista de alertas também
          // é do app, e a regra exata dela vem antes de `:id`; o lookahead da
          // genérica segue excluindo "novo" e "alertas" para que o id nunca
          // capture as duas telas fixas.
          ["/mercado/novo", "/app/mercado"],
          ["/mercado/:id((?!novo/)[^/]+)/editar", "/app/anuncio/:id"],
          ["/mercado/:id((?!novo/?$)[^/]+)", "/app/anuncio/:id"],
          ["/imoveis/alertas", "/app/imoveis/alertas"],
          ["/imoveis/novo", "/app/mercado?aba=imoveis"],
          ["/imoveis/:id((?!novo/)[^/]+)/editar", "/app/anuncio/:id"],
          ["/imoveis/:id((?!(?:novo|alertas)/?$)[^/]+)", "/app/anuncio/:id"],
          ["/pedidos/novo", "/app/pedidos/novo"],
          ["/pedidos", "/app/pedidos"],
          ["/pedidos/:id((?!novo/?$)[^/]+)", "/app/pedido/:id"],
          // F07 (RUN-177): a gestão do negócio próprio e o catálogo dela são do
          // app (Meu negócio). A ficha pública do negócio já tinha ido em
          // `/prestadores/:id`; as duas telas web que escreviam direto no
          // Supabase pelo navegador saem com o lote.
          ["/negocio/catalogo", "/app/meu-negocio"],
          ["/negocio", "/app/meu-negocio"],
          // TROCA-005 fase 2: a área do prestador inteira vira abas de "Meu
          // negócio" (fase 1). As regras com mais de um segmento e a do detalhe
          // vêm antes da genérica, porque o Next aplica a primeira que casa. O
          // detalhe leva o id; a genérica cobre favorito antigo e subrota morta.
          ["/prestador/atendimento", "/app/meu-negocio?aba=pedidos"],
          ["/prestador/pedidos", "/app/meu-negocio?aba=pedidos"],
          ["/prestador/catalogo", "/app/meu-negocio?aba=catalogo"],
          ["/prestador/conta", "/app/meu-negocio?aba=conta"],
          ["/prestador/ficha", "/app/meu-negocio?aba=ficha"],
          ["/prestador", "/app/meu-negocio"],
          ["/prestador/:demais*", "/app/meu-negocio"],
          // TROCA-005 fase 2: as denúncias do membro vivem na Ajuda do app
          // (`?aba=denuncias`), com a nova denúncia e o acompanhamento em Folha.
          // A regra de `/denuncias/nova` com alvo e a do detalhe ficam nomeadas
          // acima, porque carregam captura de query e de caminho.
          ["/denuncias", "/app/ajuda?aba=denuncias"],
          // F10: o perfil de OUTRA pessoa abre no app. RUN-172 (ADR-20261116): o
          // perfil próprio e a edição também saíram da web — transferência de
          // cidade e Força/OM privada já são do Você — e as regras EXATAS vêm
          // antes da regra do id, que segue levando o perfil alheio. A query
          // segue pelo Next: `/profile?mudar=<id>` ainda chega ao Você. O
          // lookahead continua impedindo o id de capturar os segmentos fixos.
          ["/profile", "/app/voce"],
          ["/profile/editar", "/app/voce"],
          // RUN-163: a tela de interesses saiu, e a regra exata dela vem ANTES da
          // regra do id — com o lookahead a ordem não muda o resultado, mas a
          // exata primeiro deixa o destino determinístico.
          ["/profile/interests", "/app/voce"],
          ["/profile/:id((?!(?:editar|interests)/?$)[^/]+)", "/app/perfil/:id"],
          ["/prestadores/:id", "/app/negocio/:id"],
          // F10 (RUN-184): troca de e-mail fica fora do lançamento por decisão do
          // dono em 17/11 — quem precisa troca pelo canal de Ajuda —, e senha e
          // recuperação já tinham saído (ADR-20261101 §2). A tela de conta sai
          // inteira e a seção continua no Você do app. A regra exata de `conta`
          // vem antes da exata de `/configuracoes` para o destino ser
          // determinístico, e as subrotas de bloqueados, família e notificações
          // seguem com as regras delas.
          ["/configuracoes/conta", "/app/voce"],
          ["/configuracoes/bloqueados", "/app/bloqueados"],
          ["/configuracoes/familia", "/app/voce"],
          ["/configuracoes/notificacoes", "/app/voce"],
          ["/configuracoes", "/app/voce"],
          // F10 (RUN-186): Salvos é tela do app. A página web sai inteira e a
          // lateral da casca e o atalho da Ajuda passam a apontar para o app;
          // o `?aba=` da tela antiga não sobrevive à troca (ADR-20261117-salvos).
          ["/salvos", "/app/salvos"],
          ["/inicio", "/app/inicio"],
          ["/notifications", "/app/avisos"],
          // RUN-181: a espera do RUN-177 acabou. A última tela de busca da web
          // (`/explorar/servicos`) cai no `/app/busca`, que já lê `q` e o alias
          // `search` (termo-url.ts) — a borda não reescreve o alias. A pasta
          // saiu inteira; as perdas do painel estão declaradas no card.
          // `/explorar/busca` e `/explorar` seguem no mesmo molde (LT-002).
          ["/explorar/servicos", "/app/busca"],
          ["/explorar/busca", "/app/busca"],
          ["/explorar", "/app/busca"],
          // F05: a tela antiga de eventos sai inteira. `/events/novo` vem antes
          // de `/events/:id` porque o Next aplica a primeira regra que casa e
          // `:id` capturaria "novo" como encontro. As regras com dois segmentos
          // depois do id preservam o id no destino; a query segue pelo Next.
          ["/events/novo", "/app/agenda"],
          ["/events/:id/editar", "/app/evento/:id"],
          ["/events/:id/perguntas", "/app/evento/:id"],
          ["/events/:id", "/app/evento/:id"],
          ["/events", "/app/agenda"],
          // CIDADE-169: a consulta de cidade (regra aprovada em 25/09/2026) e a
          // referência da cidade passam a ser a tela do app. `/localidade` cai na
          // cidade da própria sessão (`atual`), que é o que a tela antiga mostrava
          // com o contexto; as pílulas de transferência foram com o F10.
          ["/cidade/:id", "/app/cidade/:id"],
          ["/localidade", "/app/cidade/atual"],
        ] as const
      ).map(([source, destination]) => ({
        source,
        destination,
        permanent: false,
      })),
    ]
  },
  experimental: {
    serverActions: {
      // SEC-006: as fotos de Moradia, Pedido e Mercado vão para Server Actions
      // uma por chamada. O limite por arquivo no bucket é 10 MB, então 12 MB
      // cobre cada arquivo mais o overhead do multipart/form-data. O limite é do
      // corpo inteiro: enviar várias fotos juntas estouraria antes da action.
      bodySizeLimit: "12mb",
    },
  },
}

export default withSentryConfig(nextConfig, {
  silent: true,
})

// As regras de redirecionamento têm prova própria (apps/web/tests): o teste
// importa a configuração crua, sem o embrulho do Sentry.
export { nextConfig }
