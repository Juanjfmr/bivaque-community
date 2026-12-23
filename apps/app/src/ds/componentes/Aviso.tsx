import {
  createContext,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react"

/* Aviso rápido (snackbar): faixa escura de ponta a ponta, ação em Céu. Passar o mouse ou focar pausa.
   O Desfazer é oferecido para toda ação reversível. */

export type TipoAviso = "sucesso" | "erro" | "info"
export type NovoAviso = {
  texto: string
  tipo?: TipoAviso
  desfazer?: () => void
}

export type AvisoPendente = Readonly<{ id: number; aviso: NovoAviso }>

export type ContextoDeAvisosValor = Readonly<{
  pendentes: readonly AvisoPendente[]
  avisar: (aviso: NovoAviso) => void
  consumir: (ids: readonly number[]) => void
}>

/** Fila síncrona da moldura: o gerenciador visual (Base UI) entra tarde e drena o que já foi disparado. */
export const ContextoDeAvisos = createContext<ContextoDeAvisosValor | null>(null)

/** Traduz o pedido da tela para o que o gerente de avisos entende. */
export function montarAviso({ texto, tipo = "sucesso", desfazer }: NovoAviso) {
  return {
    title: texto,
    type: tipo,
    priority: tipo === "erro" ? ("high" as const) : ("low" as const),
    ...(desfazer ? { actionProps: { children: "Desfazer", onClick: desfazer } } : {}),
  }
}

const Gerenciador = lazy(() =>
  import("./GerenciadorDeAvisos").then((modulo) => ({ default: modulo.GerenciadorDeAvisos })),
)

/** Envolve o app uma vez; `useAvisos()` dispara. */
export function ProvedorDeAvisos({ children }: { children: ReactNode }) {
  const [pendentes, setPendentes] = useState<readonly AvisoPendente[]>([])
  const proximo = useRef(0)
  const avisar = useCallback((aviso: NovoAviso) => {
    proximo.current += 1
    const id = proximo.current
    setPendentes((atual) => [...atual, { id, aviso }])
  }, [])
  const consumir = useCallback((ids: readonly number[]) => {
    setPendentes((atual) => atual.filter((item) => !ids.includes(item.id)))
  }, [])
  const valor = useMemo(() => ({ pendentes, avisar, consumir }), [pendentes, avisar, consumir])
  return (
    <ContextoDeAvisos.Provider value={valor}>
      {children}
      <Suspense fallback={null}>
        <Gerenciador />
      </Suspense>
    </ContextoDeAvisos.Provider>
  )
}

export function useAvisos() {
  const contexto = useContext(ContextoDeAvisos)
  if (contexto === null) throw new Error("useAvisos precisa estar dentro de ProvedorDeAvisos.")
  /* o contexto muda a cada aviso; `avisar` não. Assim um efeito que avisa não se repete */
  return contexto.avisar
}
