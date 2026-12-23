import { BASE_PUBLICA, ESTADOS_DA_ENTRADA, type EstadoDaEntrada } from "@/lib/navegacao/rotas"
import { retornoValido } from "@/src/entrada/retorno"
import type { Sessao } from "./sessao"

function passoConhecido(valor: unknown): EstadoDaEntrada | null {
  return typeof valor === "string" && (ESTADOS_DA_ENTRADA as readonly string[]).includes(valor)
    ? (valor as EstadoDaEntrada)
    : null
}

export type RotaDaGuarda = "inicio" | "comunidade" | "negocios" | "voce" | "mudanca" | "entrar"

export type DecisaoDaGuarda =
  | Readonly<{ tipo: "mostrar" }>
  | Readonly<{ tipo: "convite" }>
  | Readonly<{ tipo: "ir-para-entrada"; estado: EstadoDaEntrada }>
  | Readonly<{ tipo: "ir-para-retorno" }>

/** `?opcao=ajuda` abre a Ajuda para visitante e para quem ainda não terminou a entrada. */
function abreAjuda(busca: string): boolean {
  return /(?:^|[?&])opcao=ajuda(?:&|$)/.test(busca)
}

/** Regra pura da porta de cada aba: quem entra, quem vê o convite e quem volta ao passo. */
export function decidirAcesso(rota: RotaDaGuarda, sessao: Sessao, busca = ""): DecisaoDaGuarda {
  if (rota === "entrar") {
    if (sessao.estado === "conta") return { tipo: "ir-para-retorno" }
    return { tipo: "mostrar" }
  }
  if (sessao.estado === "entrada") {
    if (rota === "voce" && abreAjuda(busca)) return { tipo: "mostrar" }
    return { tipo: "ir-para-entrada", estado: sessao.passo }
  }
  if (sessao.estado === "visitante") {
    if (rota === "voce" && abreAjuda(busca)) return { tipo: "mostrar" }
    return { tipo: "convite" }
  }
  return { tipo: "mostrar" }
}

/** Qual aba responde pelo caminho do roteador (sem a base pública). */
export function rotaDaGuarda(caminho: string): RotaDaGuarda {
  if (caminho === "/" || caminho === "/inicio") return "inicio"
  if (caminho === "/comunidade") return "comunidade"
  if (caminho === "/negocios" || caminho.startsWith("/negocio/")) return "negocios"
  // O Guia (F08) é tela de membro como Negócios: visitante vê o convite.
  if (caminho === "/guia" || caminho.startsWith("/guia/")) return "negocios"
  if (caminho === "/voce") return "voce"
  if (caminho === "/mudanca") return "mudanca"
  if (caminho === "/entrar" || caminho.startsWith("/entrar/")) return "entrar"
  return "inicio"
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
