// Gera src/ui/icones/gerados.ts a partir de @material-symbols/svg-400 (outlined),
// só com os pesos regular e fill e só com os nomes do mapa fechado abaixo.
// Rode: node scripts/gerar-icones.mjs   (o resultado é versionado)
import { readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

// nome semântico do Bivaque -> nome do Material Symbol
export const MAPA = {
  inicio: "home",
  comunidade: "groups",
  criar: "add",
  mercado: "storefront",
  voce: "person",
  conversas: "chat_bubble",
  busca: "search",
  voltar: "arrow_back",
  avancar: "arrow_forward",
  fechar: "close",
  mais: "more_horiz",
  salvar: "bookmark",
  compartilhar: "share",
  local: "location_on",
  agenda: "calendar_month",
  confirmado: "check",
  sucesso: "check_circle",
  atencao: "warning",
  informacao: "info",
  erro: "error",
  filtro: "tune",
  foto: "photo_camera",
  editar: "edit",
  apagar: "delete",
  sair: "logout",
  avisos: "notifications",
  imovel: "house",
  desapego: "sell",
  negocio: "store",
  indicacao: "thumb_up",
  pergunta: "help",
  expandir: "arrow_drop_down",
  seguir: "chevron_forward",
  offline: "cloud_off",
}

const require = createRequire(import.meta.url)
const pasta = join(dirname(require.resolve("@material-symbols/svg-400/package.json")), "outlined")
const caminho = (svg) => {
  const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1])
  if (d.length !== 1) throw new Error(`esperado 1 path, achei ${d.length}`)
  return d[0]
}

const linhas = Object.entries(MAPA).map(([nome, simbolo]) => {
  const arquivo = simbolo
  const regular = caminho(readFileSync(join(pasta, `${arquivo}.svg`), "utf8"))
  const fill = caminho(readFileSync(join(pasta, `${arquivo}-fill.svg`), "utf8"))
  return `  ${nome}: { regular: "${regular}", fill: "${fill}" },`
})

const saida = `// GERADO por scripts/gerar-icones.mjs — não edite à mão.
// Fonte: @material-symbols/svg-400 (outlined, Apache-2.0), viewBox 0 -960 960 960.
export const ICONES = {
${linhas.join("\n")}
} as const

export type NomeDoIcone = keyof typeof ICONES
`
writeFileSync(join(import.meta.dirname, "..", "src", "ui", "icones", "gerados.ts"), saida)
console.log(`gerados ${linhas.length} ícones`)
