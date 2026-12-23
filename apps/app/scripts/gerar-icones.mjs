// Gera src/ds/icones.svg (sprite de <symbol>, um por ícone) e
// src/ds/icones.gerados.ts (só nomes e quais têm versão cheia) a partir de
// @material-symbols/svg-400 (rounded), pesos regular e fill, só com os nomes
// da lista fechada abaixo.
// Rode: node scripts/gerar-icones.mjs   (o resultado é versionado)
import { readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"

// nomes do Material Symbols usados pelo Design System e pelas telas do protótipo
export const NOMES = [
  "ac_unit",
  "account_circle",
  "add",
  "add_a_photo",
  "add_business",
  "add_circle",
  "apartment",
  "apps",
  "arrow_back",
  "arrow_drop_down",
  "arrow_forward",
  "auto_awesome",
  "auto_towing",
  "back_hand",
  "badge",
  "bakery_dining",
  "block",
  "bookmark",
  "brush",
  "build",
  "cake",
  "cancel",
  "car_rental",
  "car_repair",
  "celebration",
  "chair",
  "chat",
  "chat_bubble",
  "check",
  "check_circle",
  "checkroom",
  "chevron_left",
  "chevron_right",
  "cleaning_services",
  "close",
  "cloud_off",
  "construction",
  "content_copy",
  "content_cut",
  "delete",
  "delete_forever",
  "dentistry",
  "directions_bus",
  "directions_car",
  "docs",
  "done",
  "done_all",
  "download",
  "edit",
  "electrical_services",
  "email",
  "error",
  "event",
  "expand_more",
  "explore",
  "eyeglasses",
  "family_restroom",
  "favorite",
  "fitness_center",
  "flag",
  "flight",
  "flight_land",
  "footprint",
  "forum",
  "fullscreen",
  "fullscreen_exit",
  "function",
  "grade",
  "group",
  "groups",
  "handshake",
  "handyman",
  "help",
  "history",
  "history_edu",
  "holiday_village",
  "home",
  "info",
  "input",
  "iron",
  "key",
  "kitchen",
  "label",
  "light",
  "list",
  "local_car_wash",
  "local_gas_station",
  "local_grocery_store",
  "local_pharmacy",
  "local_shipping",
  "local_taxi",
  "location_city",
  "location_on",
  "lock",
  "login",
  "logout",
  "lunch_dining",
  "manage_accounts",
  "map",
  "medical_services",
  "menu",
  "menu_book",
  "mic",
  "mode_fan",
  "more_vert",
  "night_shelter",
  "notifications",
  "notifications_active",
  "palette",
  "payments",
  "person",
  "person_add",
  "pets",
  "photo_library",
  "physical_therapy",
  "play_arrow",
  "pool",
  "print",
  "progress_activity",
  "propane_tank",
  "radio",
  "radio_button_unchecked",
  "refresh",
  "remove",
  "restaurant",
  "schedule",
  "school",
  "science",
  "search",
  "select",
  "sell",
  "send",
  "share",
  "shower",
  "signal_cellular_alt_1_bar",
  "skeleton",
  "smartphone",
  "spa",
  "start",
  "stethoscope",
  "storefront",
  "style",
  "styler",
  "swap_vert",
  "switch",
  "tabs",
  "tag",
  "thumb_up",
  "toolbar",
  "tooltip",
  "traffic",
  "tune",
  "tv",
  "undo",
  "vaccines",
  "verified",
  "verified_user",
  "videocam",
  "videocam_off",
  "visibility",
  "warehouse",
  "warning",
  "window",
  "yard",
  "zoom_in",
  "zoom_out",
]

// nomes que o pacote publica com outro nome de arquivo
const ARQUIVO = {
  auto_awesome: "wand_stars",
  done: "check",
  email: "mail",
  expand_more: "keyboard_arrow_down",
  grade: "star",
  local_grocery_store: "shopping_cart",
  smartphone: "mobile",
}

const require = createRequire(import.meta.url)
const pasta = join(dirname(require.resolve("@material-symbols/svg-400/package.json")), "rounded")
const caminho = (nome) => {
  const svg = readFileSync(join(pasta, `${nome}.svg`), "utf8")
  const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1])
  if (d.length !== 1) throw new Error(`${nome}: esperado 1 path, achei ${d.length}`)
  return d[0]
}

// desenho preenchido igual ao de linha é gravado uma vez só
const desenhos = NOMES.map((nome) => {
  const arquivo = ARQUIVO[nome] ?? nome
  const linha = caminho(arquivo)
  const cheio = caminho(`${arquivo}-fill`)
  return { nome, linha, cheio: linha === cheio ? undefined : cheio }
})

const simbolo = (id, d) =>
  `<symbol id="${id}" viewBox="0 -960 960 960"><path fill="currentColor" d="${d}"/></symbol>`

const sprite = [
  '<svg xmlns="http://www.w3.org/2000/svg">',
  "<title>Ícones do Bivaque</title>",
  ...desenhos.flatMap(({ nome, linha, cheio }) => [
    simbolo(nome, linha),
    ...(cheio === undefined ? [] : [simbolo(`${nome}-cheio`, cheio)]),
  ]),
  "</svg>",
  "",
].join("\n")

const cheios = desenhos.filter(({ cheio }) => cheio !== undefined).map(({ nome }) => nome)

const saida = `// GERADO por scripts/gerar-icones.mjs — não edite à mão.
// Fonte: @material-symbols/svg-400 (rounded, Apache-2.0), viewBox 0 -960 960 960.
// O desenho mora em icones.svg: um <symbol> por nome e "<nome>-cheio" no preenchido.
export const NOMES_ICONES = [
${NOMES.map((nome) => `  "${nome}",`).join("\n")}
] as const

export type NomeIcone = (typeof NOMES_ICONES)[number]

/** nomes com desenho preenchido próprio; os demais usam o de linha */
export const ICONES_CHEIOS: ReadonlySet<NomeIcone> = new Set([
${cheios.map((nome) => `  "${nome}",`).join("\n")}
])
`

const pastaDs = join(import.meta.dirname, "..", "src", "ds")
writeFileSync(join(pastaDs, "icones.svg"), sprite)
writeFileSync(join(pastaDs, "icones.gerados.ts"), saida)
console.log(`gerados ${NOMES.length} ícones (${cheios.length} com versão cheia)`)
