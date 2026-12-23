import { useEffect, useState } from "react"

export function conectadoAgora(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false
}

/** Avisa quando a conexão cai ou volta, para o aviso de sem conexão. */
export function useConectado(): boolean {
  const [conectado, setConectado] = useState(conectadoAgora)
  useEffect(() => {
    if (typeof window === "undefined") return
    const atualizar = () => setConectado(conectadoAgora())
    window.addEventListener("online", atualizar)
    window.addEventListener("offline", atualizar)
    atualizar()
    return () => {
      window.removeEventListener("online", atualizar)
      window.removeEventListener("offline", atualizar)
    }
  }, [])
  return conectado
}
