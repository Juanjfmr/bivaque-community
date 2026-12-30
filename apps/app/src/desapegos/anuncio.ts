import type { AnuncioDaLista } from "@/lib/dados/mercado"
import { dataDaqui, hojeEmDataLocal } from "./datas"
import { contarFiltrosAtivos, type FiltrosDosDesapegos } from "./filtros-url"

/** Leitura dos desapegos para o que a tela mostra: nunca inventa valor. */

/** Ordem que a grade mostra: o destaque na frente, o resto como veio. */
export function idsNaOrdemDaGrade(
  anuncios: readonly AnuncioDaLista[],
  destaque: AnuncioDaLista | null,
): string[] {
  const ids = anuncios.map((anuncio) => anuncio.id)
  if (destaque === null) return ids
  return [destaque.id, ...ids.filter((id) => id !== destaque.id)]
}

/** O destaque "Perto de você" da grade: só na lista inteira, sem busca, filtro ou ordem trocada. */
export function anuncioPertoDeCasa(
  anuncios: readonly AnuncioDaLista[],
  bairroDaConta: string | null,
  filtros: FiltrosDosDesapegos,
): AnuncioDaLista | null {
  if (bairroDaConta === null || bairroDaConta.trim() === "") return null
  if (filtros.q.trim() !== "" || filtros.ordem !== "recent") return null
  if (contarFiltrosAtivos(filtros) > 0) return null
  return anuncios.find((anuncio) => anuncio.bairro === bairroDaConta) ?? null
}

export function rotuloDoPreco(precoCents: number | null): string {
  if (precoCents === null) return "A combinar"
  if (precoCents === 0) return "Doação"
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: precoCents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: precoCents % 100 === 0 ? 0 : 2,
  }).format(precoCents / 100)
}

export function rotuloDaRetirada(retirada: string | null): string {
  const texto = (retirada ?? "").trim()
  return texto === "" ? "A combinar" : texto
}

/**
 * O endereço só aparece quando o servidor o devolve: ele já aplica a escolha
 * do anunciante e o nível de quem lê.
 */
export function enderecoDoDetalhe(endereco: string | null): string | null {
  const texto = (endereco ?? "").trim()
  return texto === "" ? null : texto
}

export type AnuncioDeSituacao = Readonly<{
  status: string
  precoCents: number | null
  /** Último dia na lista; ausente ou nulo é sem prazo. */
  naListaAte?: string | null
}>

/** O último dia passou e ninguém disse o que aconteceu: fora da lista, sem mudar a situação. */
export function prazoTerminou(
  anuncio: Pick<AnuncioDeSituacao, "status" | "naListaAte">,
  hoje: string = hojeEmDataLocal(),
): boolean {
  const ate = anuncio.naListaAte ?? null
  return anuncio.status === "active" && ate !== null && ate < hoje
}

const DIA_MS = 86_400_000
const DIAS_PARADO = 10
const DIAS_PERTO_DO_FIM = 3

export type MomentoDoJaVendeu =
  | Readonly<{ caso: "saiu" }>
  | Readonly<{ caso: "acaba"; ate: string }>
  | Readonly<{ caso: "parado"; dias: number }>

/**
 * A hora de perguntar "Já vendeu?" ao dono: o prazo terminou, está no fim, ou faz dias que ele não
 * mexe no anúncio. Quem acabou de responder não é perguntado de novo por três dias.
 */
export function momentoDoJaVendeu(
  anuncio: Readonly<{ status: string; naListaAte: string | null; mexidoEm: string | null }>,
  agora: Date = new Date(),
): MomentoDoJaVendeu | null {
  if (anuncio.status !== "active") return null
  const hoje = hojeEmDataLocal(agora)
  if (prazoTerminou(anuncio, hoje)) return { caso: "saiu" }
  const mexido = anuncio.mexidoEm === null ? Number.NaN : Date.parse(anuncio.mexidoEm)
  if (Number.isNaN(mexido)) return null
  const dias = Math.floor((agora.getTime() - mexido) / DIA_MS)
  const ate = anuncio.naListaAte
  if (dias >= DIAS_PERTO_DO_FIM && ate !== null && ate < dataDaqui(hoje, DIAS_PERTO_DO_FIM)) {
    return { caso: "acaba", ate }
  }
  return dias >= DIAS_PARADO ? { caso: "parado", dias } : null
}

/**
 * O marcador de situação do anúncio. Zero vendido é doado no cliente, sem
 * estado novo no banco; ativo só tem marcador quando o prazo terminou.
 */
export function rotuloDaSituacao(anuncio: AnuncioDeSituacao): string | null {
  if (anuncio.status === "sold") return anuncio.precoCents === 0 ? "Doado" : "Vendido"
  if (anuncio.status === "paused") return "Pausado"
  if (anuncio.status === "reserved") return "Reservado"
  if (anuncio.status === "closed") return "Encerrado"
  if (anuncio.status === "draft") return "Rascunho"
  if (prazoTerminou(anuncio)) return "Prazo terminou"
  return null
}

export function rotuloDaAcaoDeVenda(anuncio: Pick<AnuncioDeSituacao, "precoCents">): string {
  return anuncio.precoCents === 0 ? "Já doei" : "Já vendi"
}

export type AcaoDoSituacao = "pause" | "reactivate" | "sell"

/** O que o servidor aceita para a situação atual (espelha `transition_listing`). */
export function acoesDoDono(status: string): readonly AcaoDoSituacao[] {
  if (status === "active") return ["pause", "sell"]
  if (status === "reserved") return ["reactivate", "sell"]
  if (status === "paused" || status === "sold") return ["reactivate"]
  return []
}

/** A ação que devolve o anúncio à situação anterior; `null` quando o servidor não tem uma. */
export function acaoInversa(acao: AcaoDoSituacao, statusAnterior: string): AcaoDoSituacao | null {
  if (acao !== "reactivate") return statusAnterior === "active" ? "reactivate" : null
  if (statusAnterior === "paused") return "pause"
  return statusAnterior === "sold" ? "sell" : null
}

export function textoDaAcaoConcluida(acao: AcaoDoSituacao, precoCents: number | null): string {
  if (acao === "pause") return "Anúncio pausado."
  if (acao === "reactivate") return "Anúncio reativado."
  return precoCents === 0 ? "Anúncio marcado como doado." : "Anúncio marcado como vendido."
}

/** O que a tela diz quando o anúncio não está mais ativo para quem só olha. */
export function tituloDoEncerrado(anuncio: AnuncioDeSituacao): string {
  if (prazoTerminou(anuncio)) return "O prazo deste anúncio terminou"
  if (anuncio.status === "sold") {
    return anuncio.precoCents === 0 ? "Este item já foi doado" : "Este item já foi vendido"
  }
  if (anuncio.status === "paused" || anuncio.status === "reserved") return "Anúncio pausado"
  return "Anúncio não está mais disponível"
}

export function descricaoDoEncerrado(anuncio: AnuncioDeSituacao): string {
  if (prazoTerminou(anuncio)) return "Ele saiu da lista. Veja outros desapegos da cidade."
  if (anuncio.status === "sold") {
    return anuncio.precoCents === 0
      ? "Quem anunciou marcou o item como doado."
      : "Quem anunciou marcou o item como vendido."
  }
  if (anuncio.status === "paused" || anuncio.status === "reserved") {
    return "O anúncio saiu da lista por um tempo. Veja outros desapegos da cidade."
  }
  return "Ele pode ter saído do ar ou não estar mais disponível."
}

export function anuncioEncerradoParaOutro(
  anuncio: Pick<AnuncioDeSituacao, "status" | "naListaAte"> & { meu: boolean },
): boolean {
  return !anuncio.meu && (anuncio.status !== "active" || prazoTerminou(anuncio))
}
