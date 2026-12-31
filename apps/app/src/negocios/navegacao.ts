import { rotaPorNome } from "@/lib/navegacao/rotas"
import { buscaDoRoteador, type FiltrosDeNegocios } from "./filtros"

/** Troca de filtro na mesma rota: ao lado da ficha, preserva o estado da entrada. */
export function destinoDosFiltrosDaLista(opcoes: {
  pathname: string
  filtros: FiltrosDeNegocios
  aoLado: boolean
}): {
  to: string
  search: Readonly<Record<string, string | boolean | number>>
  replace: true
  state?: (anterior: unknown) => Record<string, unknown>
} {
  return {
    to: opcoes.pathname,
    search: buscaDoRoteador(opcoes.filtros),
    replace: true,
    ...(opcoes.aoLado
      ? {
          state: (anterior: unknown) =>
            typeof anterior === "object" && anterior !== null
              ? (anterior as Record<string, unknown>)
              : {},
        }
      : {}),
  }
}

export const ORIGEM_DA_SUGESTAO = "sugestao"

/** Marca na entrada de histórico que a tela de sugerir foi aberta de dentro do app. */
export function estadoComOrigemDaSugestao(anterior: unknown): Record<string, unknown> {
  const base =
    typeof anterior === "object" && anterior !== null ? (anterior as Record<string, unknown>) : {}
  return { ...base, origem: ORIGEM_DA_SUGESTAO }
}

export function veioDaSugestao(estado: unknown): boolean {
  return (
    typeof estado === "object" &&
    estado !== null &&
    (estado as { origem?: unknown }).origem === ORIGEM_DA_SUGESTAO
  )
}

/** Caminho da tela de sugerir negócio no catálogo de rotas. */
export function destinoDaSugestao(): string | null {
  return rotaPorNome("sugerir-negocio")?.caminho ?? null
}
