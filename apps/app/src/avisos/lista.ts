import type { InfiniteData } from "@tanstack/react-query"
import type { ListaDeAvisos } from "@/lib/dados/avisos"

export type AlvoDeLidos = Readonly<{ tipo: "todas" }> | Readonly<{ tipo: "grupo"; grupo: string }>

/**
 * Aplica no cache o que o servidor confirmou: as linhas do grupo (ou todas)
 * ficam lidas e a contagem total desce pelo número que o servidor devolveu,
 * nunca por um palpite da tela.
 */
export function comAvisosLidos(
  dados: InfiniteData<ListaDeAvisos>,
  alvo: AlvoDeLidos,
  atualizados: number,
): InfiniteData<ListaDeAvisos> {
  const total = Math.max(0, (dados.pages[0]?.naoLidos ?? 0) - atualizados)
  return {
    ...dados,
    pages: dados.pages.map((pagina) => ({
      ...pagina,
      naoLidos: total,
      avisos: pagina.avisos.map((aviso) =>
        alvo.tipo === "todas" || aviso.grupo === alvo.grupo ? { ...aviso, lida: true } : aviso,
      ),
    })),
  }
}
