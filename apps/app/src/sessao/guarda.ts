import { BASE_PUBLICA, ESTADOS_DA_ENTRADA, type EstadoDaEntrada } from "@/lib/navegacao/rotas"
import { retornoValido } from "@/src/entrada/retorno"
import type { Sessao } from "./sessao"

export type RotaDaGuarda = "inicio" | "comunidade" | "negocios" | "voce" | "entrar"

export type DecisaoDaGuarda =
  | Readonly<{ tipo: "mostrar" }>
  | Readonly<{ tipo: "convite" }>
  | Readonly<{ tipo: "ir-para-entrada"; estado: EstadoDaEntrada }>
  | Readonly<{ tipo: "ir-para-retorno" }>

/** Regra pura da porta de cada aba: quem entra, quem vê o convite e quem volta ao passo. */
export function decidirAcesso(rota: RotaDaGuarda, sessao: Sessao): DecisaoDaGuarda {
  if (rota === "entrar") {
    if (sessao.estado === "conta") return { tipo: "ir-para-retorno" }
    return { tipo: "mostrar" }
  }
  if (sessao.estado === "entrada") return { tipo: "ir-para-entrada", estado: sessao.passo }
  if (sessao.estado === "visitante" && rota !== "negocios") return { tipo: "convite" }
  return { tipo: "mostrar" }
}

/** Qual aba responde pelo caminho do roteador (sem a base pública). */
export function rotaDaGuarda(caminho: string): RotaDaGuarda {
  if (caminho === "/" || caminho === "/inicio") return "inicio"
  if (caminho === "/comunidade") return "comunidade"
  if (caminho === "/negocios" || caminho.startsWith("/negocio/")) return "negocios"
  if (caminho === "/voce") return "voce"
  if (caminho === "/entrar" || caminho.startsWith("/entrar/")) return "entrar"
  return "inicio"
}

export function passoConhecido(valor: string | null | undefined): EstadoDaEntrada | null {
  return typeof valor === "string" && (ESTADOS_DA_ENTRADA as readonly string[]).includes(valor)
    ? (valor as EstadoDaEntrada)
    : null
}

/**
 * Endereço interno da entrada levando o lugar para onde a pessoa volta.
 * O retorno só passa se for um endereço do próprio app (`retornoValido`); o
 * passo, quando informado, também precisa ser conhecido.
 */
export function caminhoDeEntrada(caminho: string, busca = "", estado?: EstadoDaEntrada): string {
  const atual = `${BASE_PUBLICA}${caminho === "/" ? "/" : caminho}${busca}`
  const retorno = retornoValido(atual)
  const passo = estado === undefined ? null : passoConhecido(estado)
  const base = passo === null ? "/entrar" : `/entrar/${passo}`
  return retorno === null ? base : `${base}?redirect=${encodeURIComponent(retorno)}`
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

/** O retorno validado vira caminho do roteador; qualquer endereço externo cai no Explorar. */
export function destinoDoRetorno(redirect: unknown): string {
  if (typeof redirect !== "string") return "/"
  const valido = retornoValido(redirect)
  if (valido === null) return "/"
  const url = new URL(valido, "https://bivaque.example.invalid")
  if (!url.pathname.startsWith("/app/")) return "/"
  const caminho = url.pathname.slice("/app".length) || "/"
  if (caminho.startsWith("//")) return "/"
  return `${caminho}${url.search}${url.hash}`
}
