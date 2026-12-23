import { Toast } from "@base-ui/react/toast"
import { useContext, useEffect, useRef } from "react"
import { ContextoDeAvisos, montarAviso } from "./Aviso"
import { PilhaDeAvisos } from "./PilhaDeAvisos"

/** Drena a fila síncrona para o gerente da Base UI; só esta parte visual carrega tarde. */
function Sincronizador() {
  const contexto = useContext(ContextoDeAvisos)
  const { add } = Toast.useToastManager()
  const processados = useRef(new Set<number>())
  const pendentes = contexto?.pendentes ?? []
  const consumir = contexto?.consumir
  useEffect(() => {
    if (pendentes.length === 0 || consumir === undefined) return
    for (const item of pendentes) {
      if (processados.current.has(item.id)) continue
      processados.current.add(item.id)
      add(montarAviso(item.aviso))
    }
    consumir(pendentes.map((item) => item.id))
  }, [pendentes, consumir, add])
  return null
}

export function GerenciadorDeAvisos() {
  return (
    <Toast.Provider timeout={6000}>
      <Sincronizador />
      <PilhaDeAvisos />
    </Toast.Provider>
  )
}
