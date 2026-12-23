import type { Sessao } from "@/src/sessao/sessao"

/** O que a Ajuda sabe da sessão: com conta, visitante ou leitura ainda sem resposta. */
export type EstadoDaSessaoNaAjuda = "conta" | "visitante" | "desconhecida"

export function estadoDaSessaoNaAjuda(sessao: Sessao | undefined): EstadoDaSessaoNaAjuda {
  if (sessao === undefined) return "desconhecida"
  return sessao.estado === "visitante" ? "visitante" : "conta"
}
