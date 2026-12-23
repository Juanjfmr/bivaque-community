import { CATEGORIAS_DO_GUIA, type CategoriaDoGuia } from "@/lib/dados/guia"
import type { NomeIcone } from "@/src/ds"

/**
 * As quatro categorias do Guia com os rótulos que a web já usa na busca e na
 * fila de curadoria: nada de inventar sinônimo só para esta tela.
 */
const ROTULOS: Readonly<Record<CategoriaDoGuia, string>> = {
  school: "Colégio",
  hospital: "Hospital",
  transporter: "Transportadora",
  courier: "Despachante",
}

const ICONES: Readonly<Record<CategoriaDoGuia, NomeIcone>> = {
  school: "school",
  hospital: "medical_services",
  transporter: "directions_bus",
  courier: "local_shipping",
}

export const CATEGORIAS_DO_GUIA_EM_ORDEM: readonly CategoriaDoGuia[] = CATEGORIAS_DO_GUIA

export function rotuloDaCategoriaDoGuia(categoria: CategoriaDoGuia): string {
  return ROTULOS[categoria]
}

export function iconeDaCategoriaDoGuia(categoria: CategoriaDoGuia): NomeIcone {
  return ICONES[categoria]
}
