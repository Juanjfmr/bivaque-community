import { useEffect, useState } from "react"

/** O texto parado por um instante: a busca não corre a cada tecla. */
export function useTextoParado(texto: string, espera = 350): string {
  const [parado, setParado] = useState(texto)
  useEffect(() => {
    const relogio = window.setTimeout(() => setParado(texto), espera)
    return () => window.clearTimeout(relogio)
  }, [texto, espera])
  return parado
}
