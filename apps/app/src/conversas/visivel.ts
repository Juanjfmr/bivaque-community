import { useEffect, useState } from "react"

function visivelAgora(): boolean {
  if (typeof document === "undefined") return true
  return document.visibilityState !== "hidden"
}

/**
 * A tela está visível para quem usa. A consulta periódica das conversas e dos
 * avisos só roda enquanto a aba está em primeiro plano.
 */
export function useTelaVisivel(): boolean {
  const [visivel, setVisivel] = useState(visivelAgora)
  useEffect(() => {
    if (typeof document === "undefined" || typeof document.addEventListener !== "function") return
    const aoMudar = () => setVisivel(visivelAgora())
    aoMudar()
    document.addEventListener("visibilitychange", aoMudar)
    return () => document.removeEventListener("visibilitychange", aoMudar)
  }, [])
  return visivel
}
