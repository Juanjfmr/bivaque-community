import { ehCategoriaDeDesapego, ehCondicaoDeDesapego } from "./catalogo"
import {
  CAMPOS_DO_DESAPEGO_VAZIOS,
  type CamposDoDesapego,
  camposIguais,
  camposVazios,
  type ModoDoFormulario,
} from "./formulario"

/**
 * O rascunho do desapego fica neste aparelho, separado pelo escopo da conta:
 * outra conta no mesmo aparelho não lê o que foi escrito. No anúncio novo a
 * chave de envio também é guardada para repetir a tentativa sem duplicar; na
 * edição, o rascunho guarda a base do anúncio para não sobrescrever o que mudou
 * no servidor.
 */

export type RascunhoDoDesapego = Readonly<{
  campos: CamposDoDesapego
  chave: string | null
  /** Na edição: os campos do anúncio em que o rascunho foi feito. */
  base?: CamposDoDesapego
}>

function chaveDe(escopo: string, id?: string): string {
  return `bivaque:desapego:${escopo}:${id ?? "novo"}`
}

function prefixoDe(escopo: string): string {
  return `bivaque:desapego:${escopo}:`
}

function padrao(): Storage | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor : ""
}

function lerCampos(salvo: Record<string, unknown>): CamposDoDesapego {
  const categoria = texto(salvo["categoria"])
  const condicao = texto(salvo["condicao"])
  const modo: ModoDoFormulario = salvo["modo"] === "doar" ? "doar" : "vender"
  return {
    titulo: texto(salvo["titulo"]),
    categoria: ehCategoriaDeDesapego(categoria) ? categoria : "",
    condicao: ehCondicaoDeDesapego(condicao) ? condicao : "",
    modo,
    preco: texto(salvo["preco"]),
    descricao: texto(salvo["descricao"]),
    bairro: texto(salvo["bairro"]),
    retirada: texto(salvo["retirada"]),
    disponivelAte: texto(salvo["disponivelAte"]),
  }
}

export function lerRascunhoDoDesapego(
  escopo: string,
  id?: string,
  armazenamento: Storage | null = padrao(),
): RascunhoDoDesapego | null {
  if (armazenamento === null) return null
  try {
    const bruto: unknown = JSON.parse(armazenamento.getItem(chaveDe(escopo, id)) ?? "null")
    if (bruto === null || typeof bruto !== "object" || Array.isArray(bruto)) return null
    const salvo = bruto as Record<string, unknown>
    const campos = lerCampos(salvo)
    const chave =
      typeof salvo["chave"] === "string" && salvo["chave"] !== "" ? salvo["chave"] : null
    const baseBruta = salvo["base"]
    const base =
      baseBruta !== null && typeof baseBruta === "object" && !Array.isArray(baseBruta)
        ? lerCampos(baseBruta as Record<string, unknown>)
        : undefined
    return base === undefined ? { campos, chave } : { campos, chave, base }
  } catch {
    return null
  }
}

export function guardarRascunhoDoDesapego(
  escopo: string,
  rascunho: RascunhoDoDesapego,
  id?: string,
  armazenamento: Storage | null = padrao(),
): void {
  if (armazenamento === null) return
  if (camposVazios(rascunho.campos)) {
    apagarRascunhoDoDesapego(escopo, id, armazenamento)
    return
  }
  try {
    armazenamento.setItem(
      chaveDe(escopo, id),
      JSON.stringify({
        ...rascunho.campos,
        chave: rascunho.chave,
        ...(rascunho.base === undefined ? {} : { base: rascunho.base }),
      }),
    )
  } catch {
    /* Aparelho sem espaço: o texto em memória continua. */
  }
}

export function apagarRascunhoDoDesapego(
  escopo: string,
  id?: string,
  armazenamento: Storage | null = padrao(),
): void {
  if (armazenamento === null) return
  try {
    armazenamento.removeItem(chaveDe(escopo, id))
  } catch {
    /* O anúncio já foi salvo. */
  }
}

/** Apaga todos os rascunhos do desapego do escopo (o novo e as edições). */
export function apagarRascunhosDoDesapego(
  escopo: string,
  armazenamento: Storage | null = padrao(),
): void {
  if (armazenamento === null) return
  const prefixo = prefixoDe(escopo)
  try {
    const chaves: string[] = []
    for (let indice = 0; indice < armazenamento.length; indice += 1) {
      const chave = armazenamento.key(indice)
      if (chave?.startsWith(prefixo)) chaves.push(chave)
    }
    for (const chave of chaves) armazenamento.removeItem(chave)
  } catch {
    /* Aparelho sem armazenamento: não há rascunho a apagar. */
  }
}

export function rascunhoVazio(): RascunhoDoDesapego {
  return { campos: CAMPOS_DO_DESAPEGO_VAZIOS, chave: null }
}

/** Na edição, rascunho só existe enquanto os campos diferem do anúncio. */
export function salvarRascunhoDaEdicao(
  escopo: string,
  id: string,
  campos: CamposDoDesapego,
  originais: CamposDoDesapego,
  armazenamento: Storage | null = padrao(),
): void {
  if (camposIguais(campos, originais)) {
    apagarRascunhoDoDesapego(escopo, id, armazenamento)
    return
  }
  guardarRascunhoDoDesapego(escopo, { campos, chave: null, base: originais }, id, armazenamento)
}

export function rascunhoIgual(a: RascunhoDoDesapego, b: RascunhoDoDesapego): boolean {
  return a.chave === b.chave && camposIguais(a.campos, b.campos)
}

/**
 * Campos iniciais da edição com o rascunho: só entram os campos que a pessoa
 * mudou em relação à base; o resto vem do anúncio atual do servidor, para o que
 * mudou lá desde o rascunho não ser sobrescrito calado.
 */
export function camposDaEdicao(
  originais: CamposDoDesapego,
  rascunho: RascunhoDoDesapego | null,
): CamposDoDesapego {
  if (rascunho === null || camposVazios(rascunho.campos)) return originais
  const base = rascunho.base
  // Sem a base não dá para separar o que a pessoa mudou do que mudou no servidor.
  if (base === undefined) return originais
  if (camposIguais(base, originais)) return rascunho.campos
  const escolher = <K extends keyof CamposDoDesapego>(chave: K): CamposDoDesapego[K] =>
    rascunho.campos[chave] !== base[chave] ? rascunho.campos[chave] : originais[chave]
  return {
    titulo: escolher("titulo"),
    categoria: escolher("categoria"),
    condicao: escolher("condicao"),
    modo: escolher("modo"),
    preco: escolher("preco"),
    descricao: escolher("descricao"),
    bairro: escolher("bairro"),
    retirada: escolher("retirada"),
    disponivelAte: escolher("disponivelAte"),
  }
}
