import type { CategoriaDeDesapego } from "./catalogo"
import type { CamposDoDesapego, ErrosDoFormulario } from "./formulario"
import { primeiroProblema } from "./formulario"

/**
 * O que o anúncio já traz preenchido. Os padrões são calculados na hora e nunca
 * gravados no rascunho: vazio continua querendo dizer "a pessoa não mexeu".
 */

const CATEGORIAS: readonly (readonly [CategoriaDeDesapego, RegExp])[] = [
  [
    "infantil",
    /brinqued|bebe|berco|carrinho|infantil|crianca|fralda|mochila|escolar|boneca|velotrol/,
  ],
  [
    "esporte",
    /bicicl|\bbike|patin|skate|esteira|haltere|\bbola\b|prancha|raquete|tenis de|barraca|chuteira/,
  ],
  [
    "eletronicos",
    /televis|\btv\b|celular|iphone|notebook|computador|monitor|impressora|videogame|playstation|xbox|caixa de som|fone de/,
  ],
  ["veiculos", /\bcarro\b|\bmoto\b|motocicleta|pneu|capacete|som automotivo|bagageiro/],
  [
    "casa_moveis",
    /sofa|mesa|cadeira|poltrona|armario|guarda|cama|colchao|geladeira|fogao|maquina|\bar\b|ventilador|tapete|cortina|panela|estante|rack|comoda|micro/,
  ],
]

export function categoriaSugerida(titulo: string): CategoriaDeDesapego {
  const base = titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
  return CATEGORIAS.find(([, regra]) => regra.test(base))?.[0] ?? "outros"
}

export const RETIRADAS = ["A combinar", "Na portaria", "Em casa", "Posso levar"] as const

export const PRAZOS: readonly (readonly [string, number])[] = [
  ["1 semana", 7],
  ["15 dias", 15],
  ["30 dias", 30],
]

/** A data de calendário tantos dias depois de `hoje` (`AAAA-MM-DD`). */
export function dataDaqui(hoje: string, dias: number): string {
  const data = new Date(`${hoje}T00:00:00.000Z`)
  data.setUTCDate(data.getUTCDate() + dias)
  return data.toISOString().slice(0, 10)
}

export function camposComPadroes(
  campos: CamposDoDesapego,
  padroes: { hoje: string; bairro: string },
): CamposDoDesapego {
  return {
    ...campos,
    categoria: campos.categoria === "" ? categoriaSugerida(campos.titulo) : campos.categoria,
    condicao: campos.condicao === "" ? "used" : campos.condicao,
    bairro: campos.bairro === "" ? padroes.bairro : campos.bairro,
    disponivelAte: campos.disponivelAte === "" ? dataDaqui(padroes.hoje, 30) : campos.disponivelAte,
  }
}

/** O que falta, dito como convite; sem frase própria, vale a do formulário. */
export function faltaNoDesapego(campos: CamposDoDesapego, erros: ErrosDoFormulario): string {
  const primeiro = primeiroProblema(erros)
  if (primeiro === "") return ""
  if (primeiro === erros.titulo && campos.titulo.trim().length < 3) return "Diga o que é."
  if (primeiro === erros.preco && campos.preco.trim() === "") {
    return "Coloque o preço ou escolha doar."
  }
  if (primeiro === erros.descricao && campos.descricao.trim() === "") {
    return "Conte como o item está."
  }
  return primeiro
}
