import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { atendeEmLoja } from "./mensagem"

/** O que dá para escolher na lista de Negócios: atendimento, ordem e o atalho de cada categoria. */

/** Uma escolha só, com os códigos que o servidor calcula na leitura (`agora.quando`). */
export const QUANDO = ["aberto", "hoje", "noite", "amanha"] as const

export const ehQuando = (codigo: string) => (QUANDO as readonly string[]).includes(codigo)

function rotuloDoQuando(codigo: string, categoria: string | null, hoje = new Date()): string {
  if (codigo === "hoje") return "Ainda hoje"
  if (codigo === "noite") return "Hoje à noite"
  if (codigo === "amanha") {
    const dia = (hoje.getDay() + 1) % 7
    return dia === 6 ? "Amanhã, sábado" : dia === 0 ? "Amanhã, domingo" : "Amanhã"
  }
  return categoria === null || atendeEmLoja(categoria) ? "Aberto agora" : "Atende agora"
}

/** Na ordem do painel de filtros. Os códigos de "como atende" são os do servidor. */
export const ATENDIMENTOS = [
  { id: "foto", rotulo: "Com fotos" },
  { id: "entrega", rotulo: "Faz entrega" },
  { id: "retirada", rotulo: "Retirada no local" },
  { id: "encomenda", rotulo: "Por encomenda" },
  { id: "em_casa", rotulo: "Atende em casa" },
  { id: "hora_marcada", rotulo: "Hora marcada" },
  { id: "orcamento_gratis", rotulo: "Orçamento grátis" },
  { id: "garantia", rotulo: "Dá garantia" },
  { id: "emergencia", rotulo: "Atende emergência" },
  { id: "cartao", rotulo: "Aceita cartão" },
] as const

export function ehAtendimento(codigo: string): boolean {
  return ehQuando(codigo) || ATENDIMENTOS.some((item) => item.id === codigo)
}

export function rotuloDoAtendimento(codigo: string, categoria: string | null = null): string {
  if (ehQuando(codigo)) return rotuloDoQuando(codigo, categoria)
  return ATENDIMENTOS.find((item) => item.id === codigo)?.rotulo ?? codigo
}

export function temAtendimento(negocio: ResumoDoNegocio, codigo: string): boolean {
  if (codigo === "foto") return negocio.foto !== undefined
  if (ehQuando(codigo)) return negocio.agora?.quando.includes(codigo) === true
  if (codigo === "cartao") return negocio.aceitaCartao === true
  return negocio.modos?.includes(codigo) === true
}

/** Até dois fatos na linha: primeiro o que a pessoa filtrou, depois como o negócio atende. */
export function fatosDaLinha(negocio: ResumoDoNegocio, escolhidos: readonly string[]) {
  const doNegocio = ATENDIMENTOS.filter(
    ({ id }) => id !== "foto" && temAtendimento(negocio, id),
  ).map(({ id, rotulo }) => ({ texto: rotulo, destaque: escolhidos.includes(id) }))
  return doNegocio.sort((a, b) => Number(b.destaque) - Number(a.destaque)).slice(0, 2)
}

const ATALHO_DA_CATEGORIA: Readonly<Record<string, string>> = {
  casa_e_reformas: "em_casa",
  assistencia_tecnica: "em_casa",
  beleza: "em_casa",
  alimentacao: "entrega",
  eventos_e_festas: "entrega",
}

export function atalhoDaCategoria(categoria: string | null): string | null {
  return categoria === null ? "foto" : (ATALHO_DA_CATEGORIA[categoria] ?? null)
}

export const ORDENS = [
  {
    id: "completos",
    rotulo: "Mais completos",
    descricao: "Citados por famílias, depois quem mostra mais do trabalho",
  },
  {
    id: "nome",
    rotulo: "De A a Z",
    naFolha: "Nome de A a Z",
    descricao: "Em ordem alfabética",
  },
  { id: "perto", rotulo: "Mais perto", naFolha: "Mais perto de você", descricao: "" },
  { id: "indicados", rotulo: "Mais indicados", descricao: "Pelas famílias da cidade" },
] as const

export type OrdemDosNegocios = (typeof ORDENS)[number]["id"]

export function ehOrdemDosNegocios(valor: unknown): valor is OrdemDosNegocios {
  return ORDENS.some((ordem) => ordem.id === valor)
}

/** A lista chega de A a Z; quem empata continua assim. Pagamento nunca entra. */
export function ordenarNegocios(
  negocios: readonly ResumoDoNegocio[],
  ordem: OrdemDosNegocios,
): readonly ResumoDoNegocio[] {
  if (ordem === "nome") return negocios
  if (ordem === "perto") {
    const km = (negocio: ResumoDoNegocio) => negocio.distanciaKm ?? Number.MAX_VALUE
    return [...negocios].sort((a, b) => km(a) - km(b))
  }
  const nota = (negocio: ResumoDoNegocio) =>
    ordem === "indicados" ? negocio.indicacoes : (negocio.completo ?? 0)
  return [...negocios].sort((a, b) => nota(b) - nota(a))
}

/** Os cortes do filtro de distância; além do último vale qualquer uma. */
export const DISTANCIAS_KM = [1, 2, 5, 10] as const

/** "Mais indicados" pede a primeira indicação; "Mais perto", bairro no perfil e no negócio. */
export function ordensDisponiveis(negocios: readonly ResumoDoNegocio[]) {
  return ORDENS.filter((ordem) => {
    if (ordem.id === "indicados") return negocios.some((negocio) => negocio.indicacoes > 0)
    if (ordem.id === "perto") return negocios.some((negocio) => negocio.distanciaKm !== undefined)
    return true
  })
}
