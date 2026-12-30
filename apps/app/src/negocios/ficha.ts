import type { Negocio } from "@/lib/dados/negocios"
import { TEXTOS } from "@/src/ds"
import { descricao, segmento } from "./busca"
import { estadoDaFalha } from "./falha"
import { precoEmReais } from "./formulario"

/** A ficha é de quem lê: tem dono e não aceita pedido desta conta. */
export function ehDonaDaFicha(negocio: Pick<Negocio, "reivindicado" | "podePedir">): boolean {
  return negocio.reivindicado && !negocio.podePedir
}

/** Página sem foto, texto nem serviço: o convite ao dono ganha destaque. */
export function fichaVazia(negocio: Negocio): boolean {
  return (
    negocio.fotos.length === 0 &&
    negocio.servicos.length === 0 &&
    (descricao(negocio) ?? "").trim() === ""
  )
}

export type AcaoDaFicha = Readonly<{
  folha: "corrigir" | "assumir" | "remover"
  titulo: string
  texto: string
}>

/** O que cabe pedir sobre a página. Quem é dono edita a própria ficha, não relata. */
export function acoesDaFicha(negocio: Negocio): readonly AcaoDaFicha[] {
  const dona = ehDonaDaFicha(negocio)
  const acoes: readonly (AcaoDaFicha | false)[] = [
    !dona && {
      folha: "assumir",
      titulo: "Assumir negócio",
      texto: "Gerencie informações e fotos.",
    },
    !dona && {
      folha: "corrigir",
      titulo: "Corrigir informação",
      texto: "Indique um detalhe que mudou.",
    },
    {
      folha: "remover",
      titulo: "Pedir remoção",
      texto: "Tire o negócio do Bivaque.",
    },
  ]
  return acoes.filter((acao) => acao !== false)
}

/** Estado da entrada de histórico: a ficha já abre em "É seu negócio?". */
export function estadoParaAssumir(anterior: unknown): Record<string, unknown> {
  const base = typeof anterior === "object" && anterior !== null ? anterior : {}
  return { ...base, eMeuNegocio: true }
}

export function semMarcaDeAssumir(anterior: unknown): Record<string, unknown> {
  const { eMeuNegocio: _, ...resto } = estadoParaAssumir(anterior)
  return resto
}

export function veioParaAssumir(estado: unknown): boolean {
  return (estado as { eMeuNegocio?: unknown } | null | undefined)?.eMeuNegocio === true
}

export const MOTIVOS_DA_REMOCAO = [
  "O negócio fechou",
  "O negócio está duplicado",
  TEXTOS.ajuda.removerNegocio,
  "Outro motivo",
] as const

/** Nome, segmento, cidade e o endereço da página. O telefone nunca vai junto. */
export function textoParaCompartilhar(negocio: Negocio): string {
  const sobre = [segmento(negocio), negocio.cidade].filter((parte) => parte !== "").join(", ")
  return `${negocio.nome} (${sobre}) no Bivaque: https://www.bivaque.app/app/negocio/${negocio.id}`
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
