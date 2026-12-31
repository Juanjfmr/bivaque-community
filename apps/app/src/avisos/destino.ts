import { destinoEmRota } from "@/lib/dados/avisos"
import { caminhoComParametros } from "@/lib/navegacao/rotas"

/**
 * Telas de destino que existem no app novo. Evento, grupo, publicação, pedido e
 * chamados ainda não têm tela: o aviso aparece sem link, nunca um 404. O guia
 * só vira link quando o aviso traz o id do verbete.
 */
export const TELAS_DE_DESTINO: ReadonlySet<string> = new Set([
  "conversa",
  "pergunta",
  "anuncio",
  "comunidade",
  "negocios",
  "negocio",
  "mudanca",
  "verbete",
  "voce",
  "entrar",
])

export type DestinoDoAviso = Readonly<{ nome: string; caminho: string }>

/**
 * O destino que o servidor devolve vira caminho do roteador só quando a rota
 * existe no app. Fora da lista, `null`: o aviso continua legível, sem link.
 * O aviso do Guia leva ao verbete pelo id; sem id, fica sem link.
 */
export function caminhoDoAviso(destino: string): DestinoDoAviso | null {
  const alvo = destinoEmRota(destino)
  if (alvo === null) return null
  if (alvo.nome === "guia") {
    const id = alvo.parametros?.["id"]
    if (id === undefined) return null
    const caminho = caminhoComParametros("verbete", { id })
    return caminho === null ? null : { nome: "verbete", caminho }
  }
  if (!TELAS_DE_DESTINO.has(alvo.nome)) return null
  const caminho = caminhoComParametros(alvo.nome, alvo.parametros)
  if (caminho === null) return null
  return { nome: alvo.nome, caminho: `${caminho}${alvo.busca ?? ""}` }
}
