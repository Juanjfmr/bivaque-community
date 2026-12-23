import { ehCategoriaDeDesapego, ehCondicaoDeDesapego } from "./catalogo"
import {
  CAMPOS_DO_DESAPEGO_VAZIOS,
  type CamposDoDesapego,
  camposVazios,
  type ModoDoFormulario,
} from "./formulario"

/**
 * O rascunho do desapego fica neste aparelho, separado pelo escopo da conta:
 * outra conta no mesmo aparelho não lê o que foi escrito. No anúncio novo a
 * chave de envio também é guardada para repetir a tentativa sem duplicar.
 */

export type RascunhoDoDesapego = Readonly<{
  campos: CamposDoDesapego
  chave: string | null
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
    const categoria = texto(salvo["categoria"])
    const condicao = texto(salvo["condicao"])
    const modo: ModoDoFormulario = salvo["modo"] === "doar" ? "doar" : "vender"
    const campos: CamposDoDesapego = {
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
    const chave =
      typeof salvo["chave"] === "string" && salvo["chave"] !== "" ? salvo["chave"] : null
    return { campos, chave }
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
  if (camposVazios(rascunho.campos) && rascunho.chave === null) {
    apagarRascunhoDoDesapego(escopo, id, armazenamento)
    return
  }
  try {
    armazenamento.setItem(
      chaveDe(escopo, id),
      JSON.stringify({
        ...rascunho.campos,
        chave: rascunho.chave,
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
