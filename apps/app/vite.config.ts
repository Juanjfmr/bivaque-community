import { rmSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath, URL } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { type Connect, defineConfig, type Plugin } from "vite"

/**
 * O host estático publica o app em `/app/`. Sem a barra, o Vite responde a
 * sugestão ("did you mean /app/"), que não é um endereço do app — mas é `/app`
 * que o ADR §8 publica. Este apelido redireciona `/app` (com a consulta que
 * vier) para o endereço com barra, no dev e no preview: os dois chegam ao
 * mesmo Início, sem texto de sugestão do host.
 */
function apelidoSemBarra(middlewares: Connect.Server): void {
  middlewares.use((requisicao, resposta, seguir) => {
    const url = requisicao.url ?? ""
    if (url === "/app" || url.startsWith("/app?")) {
      resposta.statusCode = 308
      resposta.setHeader("Location", `/app/${url.slice("/app".length)}`)
      resposta.end()
      return
    }
    seguir()
  })
}

const enderecoSemBarra: Plugin = {
  name: "bivaque-app-endereco-sem-barra",
  configureServer(servidor) {
    apelidoSemBarra(servidor.middlewares)
  },
  configurePreviewServer(servidor) {
    apelidoSemBarra(servidor.middlewares)
  },
}

let baseDoBuild = "/app/"
let pastaDemoDoBuild = ""
const removerDemoDoBuild: Plugin = {
  name: "bivaque-sem-demo-no-build",
  apply: "build",
  configResolved(config) {
    baseDoBuild = config.base
    pastaDemoDoBuild = resolve(config.root, config.build.outDir, "demo")
  },
  closeBundle() {
    rmSync(pastaDemoDoBuild, { recursive: true, force: true })
  },
}

// Os sprites (ícones e ilustrações) são pedidos pelo <use> quando o React
// desenha a tela; o preload no HTML adianta os arquivos e evita piscar na
// abertura.
const SPRITES = /^assets\/(?:icones|ilustracoes)-[^/]+\.svg$/
const preloadDosSprites: Plugin = {
  name: "bivaque-preload-sprites",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(_pagina, ctx) {
      const sprites = Object.values(ctx.bundle ?? {}).filter(
        (item) => item.type === "asset" && SPRITES.test(item.fileName),
      )
      return sprites.map((sprite) => ({
        tag: "link",
        attrs: {
          rel: "preload",
          as: "image",
          type: "image/svg+xml",
          href: `${baseDoBuild}${sprite.fileName}`,
        },
        injectTo: "head",
      }))
    },
  },
}

// Pedaços que a página inicial já carregou: pedi-los de novo ao abrir cada rota
// não adianta nada e engorda o mapa de preload, que vai no JS inicial. Nome que
// sair daqui ou da abertura só muda a dica; o import continua carregando o pedaço.
const JA_NA_ABERTURA =
  /(?:^|\/)(?:Icon|cache|cliente|cn|cofre|jsx-runtime|preload-helper|react|useBaseQuery|useLocation|useNavigate|useQuery)-[\w-]{8}\.js$/

export default defineConfig({
  base: "/app/",
  build: {
    modulePreload: {
      resolveDependencies: (_arquivo, dependencias, { hostType }) =>
        hostType === "js"
          ? dependencias.filter((dependencia) => !JA_NA_ABERTURA.test(dependencia))
          : dependencias,
    },
  },
  plugins: [react(), tailwindcss(), enderecoSemBarra, removerDemoDoBuild, preloadDosSprites],
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
})
