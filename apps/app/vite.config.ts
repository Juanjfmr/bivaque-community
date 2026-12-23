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

// O sprite de ícones é pedido pelo <use> quando o React desenha a barra; o
// preload no HTML adianta o arquivo e evita o ícone piscar na abertura.
const preloadDosIcones: Plugin = {
  name: "bivaque-preload-icones",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(pagina, ctx) {
      const sprite = Object.values(ctx.bundle ?? {}).find(
        (item) => item.type === "asset" && /^assets\/icones-[^/]+\.svg$/.test(item.fileName),
      )
      if (sprite === undefined || sprite.type !== "asset") return pagina
      return [
        {
          tag: "link",
          attrs: {
            rel: "preload",
            as: "image",
            type: "image/svg+xml",
            href: `${baseDoBuild}${sprite.fileName}`,
          },
          injectTo: "head",
        },
      ]
    },
  },
}

export default defineConfig({
  base: "/app/",
  plugins: [react(), tailwindcss(), enderecoSemBarra, removerDemoDoBuild, preloadDosIcones],
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
})
