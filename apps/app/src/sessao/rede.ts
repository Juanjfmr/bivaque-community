import { useEffect, useRef, useState } from "react"

export function conectadoAgora(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false
}

/** Faz de novo quando a internet volta, uma vez a cada volta. */
export function useAoReconectar(fazer: () => void): void {
  const atual = useRef(fazer)
  atual.current = fazer
  useEffect(() => {
    const aoVoltar = () => atual.current()
    window.addEventListener("online", aoVoltar)
    return () => window.removeEventListener("online", aoVoltar)
  }, [])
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
