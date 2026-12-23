/** Marca na entrada de histórico que a caixa foi aberta a partir da lista de conversas. */
const ORIGEM_DA_CAIXA = "caixa"

function baseDoEstado(anterior: unknown): Record<string, unknown> {
  return typeof anterior === "object" && anterior !== null
    ? { ...(anterior as Record<string, unknown>) }
    : {}
}

export function estadoComOrigemDaCaixa(anterior: unknown): Record<string, unknown> {
  return { ...baseDoEstado(anterior), origem: ORIGEM_DA_CAIXA }
}

export function veioDaCaixa(estado: unknown): boolean {
  return (
    typeof estado === "object" &&
    estado !== null &&
    (estado as { origem?: unknown }).origem === ORIGEM_DA_CAIXA
  )
}
