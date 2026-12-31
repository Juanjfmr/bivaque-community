export type Ponto = Readonly<{ lat: number; lng: number }>

/** Distância em linha reta, em km. Entre centros de bairro é uma aproximação. */
export function distanciaKm(a: Ponto, b: Ponto): number {
  const rad = (grau: number) => (grau * Math.PI) / 180
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/**
 * A distância até o bairro atendido mais próximo. Sem bairro conhecido dos dois lados não há
 * número: o negócio vai para o fim da ordem, não para uma distância inventada.
 */
export function distanciaAteOsBairros(
  origem: Ponto | null,
  bairros: readonly string[],
  centros: ReadonlyMap<string, Ponto>,
): number | null {
  if (origem === null) return null
  const distancias = bairros.flatMap((bairro) => {
    const centro = centros.get(bairro)
    return centro ? [distanciaKm(origem, centro)] : []
  })
  return distancias.length === 0 ? null : Math.min(...distancias)
}
