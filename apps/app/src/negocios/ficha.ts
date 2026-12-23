import type { Negocio } from "@/lib/dados/negocios"
import type { NomeIlustracao } from "@/src/ds"
import { estadoDaFalha } from "./falha"
import { precoEmReais } from "./formulario"

/** A arte de reserva da ficha quando o negócio ainda não tem foto. */
const ILUSTRACOES: Readonly<Record<string, NomeIlustracao>> = {
  alimentacao: "comida",
  casa_e_reformas: "casa",
  assistencia_tecnica: "tecnica",
  mudanca_e_transporte: "mudanca",
  imoveis: "imoveis",
  documentacao_e_financas: "docs",
  saude_e_bem_estar: "saude",
  beleza: "beleza",
  educacao_e_aulas: "escola",
  automotivo: "carro",
  eventos_e_festas: "festas",
  pets: "pets",
}

export function ilustracaoDaCategoria(categoria: string): NomeIlustracao {
  return ILUSTRACOES[categoria] ?? "busca"
}

/** Preço de referência do serviço: sem valor é "Sob consulta", nunca zero. */
export function precoDoServico(precoCentavos: number | null): string {
  if (precoCentavos === null) return "Sob consulta"
  if (precoCentavos === 0) return "Grátis"
  return precoEmReais(precoCentavos)
}

export type TelaDaFicha =
  | Readonly<{ tipo: "id-invalido" }>
  | Readonly<{ tipo: "carregando" }>
  | Readonly<{ tipo: "sem-conexao" }>
  | Readonly<{ tipo: "indisponivel" }>
  | Readonly<{ tipo: "falha"; erro: unknown }>
  | Readonly<{ tipo: "ficha"; negocio: Negocio; aviso: unknown | null }>

/**
 * Só 401/403/404 tiram a ficha quando já existe dado em cache; qualquer outra
 * falha mantém a ficha montada e só avisa (o que foi digitado não se perde).
 */
export function telaDaFicha(opcoes: {
  idValido: boolean
  data: Negocio | undefined
  isError: boolean
  error: unknown
  fetchStatus: string
}): TelaDaFicha {
  if (!opcoes.idValido) return { tipo: "id-invalido" }
  if (opcoes.isError) {
    const estado = estadoDaFalha(opcoes.error)
    const trocaTela = estado === "indisponivel" || estado === "sem-permissao"
    if (opcoes.data !== undefined && !trocaTela) {
      return { tipo: "ficha", negocio: opcoes.data, aviso: opcoes.error }
    }
    if (estado === "indisponivel") return { tipo: "indisponivel" }
    return { tipo: "falha", erro: opcoes.error }
  }
  if (opcoes.data !== undefined) {
    return { tipo: "ficha", negocio: opcoes.data, aviso: null }
  }
  if (opcoes.fetchStatus === "paused") return { tipo: "sem-conexao" }
  return { tipo: "carregando" }
}
