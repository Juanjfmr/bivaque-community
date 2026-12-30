import type { InfiniteData } from "@tanstack/react-query"
import type { AvisoRecebido, ListaDeAvisos } from "@/lib/dados/avisos"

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

export type DiaDoAviso = "Hoje" | "Ontem" | "Antes"

function inicioDoDia(data: Date): number {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate()).getTime()
}

/** O dia no relógio de quem lê; data torta vai para "Antes", nunca para "Hoje". */
export function diaDoAviso(iso: string, agora: Date = new Date()): DiaDoAviso {
  const quando = new Date(iso)
  if (Number.isNaN(quando.getTime())) return "Antes"
  const dias = Math.round((inicioDoDia(agora) - inicioDoDia(quando)) / 86_400_000)
  if (dias <= 0) return "Hoje"
  return dias === 1 ? "Ontem" : "Antes"
}

/** Os não lidos por dia, na ordem do servidor; dia sem aviso não aparece. */
export function gruposDosAvisos(
  avisos: readonly AvisoRecebido[],
  agora: Date = new Date(),
): readonly Readonly<{ dia: DiaDoAviso; avisos: readonly AvisoRecebido[] }>[] {
  const naoLidos = avisos.filter((aviso) => !aviso.lida)
  return (["Hoje", "Ontem", "Antes"] as const)
    .map((dia) => ({
      dia,
      avisos: naoLidos.filter((aviso) => diaDoAviso(aviso.criadaEm, agora) === dia),
    }))
    .filter((grupo) => grupo.avisos.length > 0)
}
