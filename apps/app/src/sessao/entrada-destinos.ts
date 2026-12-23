import { ESTADOS_DA_ENTRADA, type EstadoDaEntrada } from "@/lib/navegacao/rotas"
import { retornoValido } from "@/src/entrada/retorno"
import { decidirAcesso } from "./guarda"
import type { Sessao } from "./sessao"

/** Regras de endereço da tela de entrada, carregadas com ela e fora da abertura do app. */

export function passoConhecido(valor: string | null | undefined): EstadoDaEntrada | null {
  return typeof valor === "string" && (ESTADOS_DA_ENTRADA as readonly string[]).includes(valor)
    ? (valor as EstadoDaEntrada)
    : null
}

/** Um passo da entrada com o retorno da URL, só quando ele é do próprio app. */
export function caminhoDoPassoDaEntrada(estado: EstadoDaEntrada | null, redirect: unknown): string {
  const passo = passoConhecido(estado)
  const base = passo === null ? "/entrar" : `/entrar/${passo}`
  const retorno = typeof redirect === "string" ? retornoValido(redirect) : null
  return retorno === null ? base : `${base}?redirect=${encodeURIComponent(retorno)}`
}

function passoDaTela(caminho: string): string | null {
  return caminho.startsWith("/entrar/") ? caminho.slice("/entrar/".length) : null
}

/**
 * Para onde a tela de entrada navega ao abrir, ou `null` se já está no lugar
 * certo. Troca de passo e limpeza de passo desconhecido levam o `redirect`
 * validado junto, para o retorno não se perder no meio da entrada.
 */
export function alvoDaTelaDeEntrada(
  caminho: string,
  redirect: unknown,
  sessao: Sessao,
): string | null {
  const estadoNaUrl = passoDaTela(caminho)
  const conhecido = passoConhecido(estadoNaUrl)
  if (decidirAcesso("entrar", sessao).tipo === "ir-para-retorno") {
    return destinoDoRetorno(redirect)
  }
  if (sessao.estado === "entrada") {
    return conhecido === sessao.passo ? null : caminhoDoPassoDaEntrada(sessao.passo, redirect)
  }
  return estadoNaUrl !== null && conhecido === null ? caminhoDoPassoDaEntrada(null, redirect) : null
}

const ORIGEM_BASE = "https://bivaque.example.invalid"

/** O retorno validado é de outra aplicação (painel, convite ou grupo no Next). */
export function retornoDeOutraAplicacao(redirect: unknown): boolean {
  if (typeof redirect !== "string") return false
  const valido = retornoValido(redirect)
  if (valido === null) return false
  return !new URL(valido, ORIGEM_BASE).pathname.startsWith("/app/")
}

/**
 * O retorno validado vira caminho do app ou endereço do Next; qualquer
 * endereço externo cai no Explorar. No aparelho o painel não abre: cai no início.
 */
export function destinoDoRetorno(redirect: unknown, nativo = false): string {
  if (typeof redirect !== "string") return "/"
  const valido = retornoValido(redirect)
  if (valido === null) return "/"
  const url = new URL(valido, ORIGEM_BASE)
  if (url.pathname.startsWith("/app/")) {
    const caminho = url.pathname.slice("/app".length) || "/"
    if (caminho.startsWith("//")) return "/"
    return `${caminho}${url.search}${url.hash}`
  }
  if (nativo) return "/"
  return `${url.pathname}${url.search}${url.hash}`
}

/**
 * Para onde a entrada leva quem já tem sessão: do app é navegação do roteador
 * (`completa: false`); do Next é troca da página inteira com `replace`.
 */
export function navegacaoDoRetorno(
  redirect: unknown,
  nativo = false,
): Readonly<{ href: string; completa: boolean }> {
  return {
    href: destinoDoRetorno(redirect, nativo),
    completa: !nativo && retornoDeOutraAplicacao(redirect),
  }
}
