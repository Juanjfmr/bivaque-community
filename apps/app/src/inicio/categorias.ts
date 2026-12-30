/**
 * Categorias de negócio do banco (enum `provider_category`) como a tela fala:
 * o rótulo de cada código e os grupos da grade "Explorar" da Busca.
 */

import type { NomeForma, NomeIcone } from "@/src/ds"

const ROTULOS: Readonly<Record<string, string>> = {
  alimentacao: "Alimentação",
  casa_e_reformas: "Casa e reformas",
  assistencia_tecnica: "Assistência técnica",
  mudanca_e_transporte: "Mudança e transporte",
  imoveis: "Imóveis",
  documentacao_e_financas: "Documentação e finanças",
  saude_e_bem_estar: "Saúde e bem-estar",
  beleza: "Beleza",
  educacao_e_aulas: "Educação e aulas",
  automotivo: "Automotivo",
  eventos_e_festas: "Eventos e festas",
  pets: "Pets",
}

/** Rótulo do código; código desconhecido aparece como veio, nunca some. */
export function rotuloDaCategoria(codigo: string): string {
  return ROTULOS[codigo] ?? codigo
}

export type GrupoDeCategoria = Readonly<{
  id: string
  rotulo: string
  icone: NomeIcone
  codigos: readonly string[]
}>

export const EXPLORAR: readonly GrupoDeCategoria[] = [
  { id: "saude", rotulo: "Saúde", icone: "medical_services", codigos: ["saude_e_bem_estar"] },
  { id: "educacao", rotulo: "Educação", icone: "school", codigos: ["educacao_e_aulas"] },
  {
    id: "reparos",
    rotulo: "Casa e reparos",
    icone: "build",
    codigos: ["casa_e_reformas", "assistencia_tecnica"],
  },
  {
    id: "mudanca",
    rotulo: "Mudança e transporte",
    icone: "local_shipping",
    codigos: ["mudanca_e_transporte"],
  },
  { id: "beleza", rotulo: "Beleza", icone: "person", codigos: ["beleza"] },
  { id: "automotivo", rotulo: "Automotivo", icone: "directions_car", codigos: ["automotivo"] },
  { id: "imoveis", rotulo: "Imóveis", icone: "home", codigos: ["imoveis"] },
  {
    id: "documentacao",
    rotulo: "Documentação e finanças",
    icone: "history_edu",
    codigos: ["documentacao_e_financas"],
  },
  { id: "pets", rotulo: "Pets", icone: "pets", codigos: ["pets"] },
  {
    id: "comida",
    rotulo: "Festas e comida",
    icone: "cake",
    codigos: ["alimentacao", "eventos_e_festas"],
  },
]

/** Código de categoria que a tela e o servidor conhecem; qualquer outro não vira filtro. */
export function categoriaConhecida(codigo: string): boolean {
  return Object.hasOwn(ROTULOS, codigo)
}

export function negocioDoGrupo(grupoId: string | null, categoria: string): boolean {
  const grupo = EXPLORAR.find((item) => item.id === grupoId)
  return grupo !== undefined && grupo.codigos.includes(categoria)
}

/** Ícone do grupo da categoria; código desconhecido cai na loja genérica. */
export function iconeDaCategoria(codigo: string): NomeIcone {
  return EXPLORAR.find((grupo) => grupo.codigos.includes(codigo))?.icone ?? "storefront"
}

const FORMAS: Readonly<Record<string, NomeForma>> = {
  alimentacao: "biscoito9",
  casa_e_reformas: "arco",
  assistencia_tecnica: "gema",
  mudanca_e_transporte: "pilula",
  imoveis: "quadrado",
  saude_e_bem_estar: "biscoito4",
  beleza: "trevo4",
  educacao_e_aulas: "pentagono",
  automotivo: "biscoito6",
  eventos_e_festas: "explosao",
  pets: "trevo8",
}

/** A forma ao fundo da arte do negócio sem foto. */
export function formaDaCategoria(codigo: string): NomeForma {
  return FORMAS[codigo] ?? "biscoito12"
}
