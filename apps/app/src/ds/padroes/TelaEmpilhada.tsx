import { type ReactNode, type TouchEventHandler, useEffect, useRef, useState } from "react"
import { cn } from "../cn"

const ENTRADA = {
  lado: "starting:translate-x-full",
  foto: "starting:opacity-0",
  criar: "origin-[88%_94%] starting:translate-y-6 starting:scale-90 starting:opacity-0",
} as const

const SAIDA = {
  lado: "translate-x-full",
  foto: "opacity-0",
  criar: "origin-[88%_94%] translate-y-6 scale-90 opacity-0",
} as const

/** A tela nova entra pela direita (ou nasce da foto ou do botão Criar) e sai pelo mesmo caminho.
 *  Quem monta passa `saindo` e só desmonta em `aoSair`. */
export function TelaEmpilhada({
  modo = "lado",
  ativa = true,
  saindo = false,
  aoSair,
  onBorda,
  coluna = false,
  className,
  children,
}: {
  modo?: "lado" | "foto" | "criar"
  ativa?: boolean
  saindo?: boolean
  aoSair?: () => void
  onBorda?: TouchEventHandler<HTMLDivElement>
  /** em tela larga ocupa uma coluna ao lado da lista (o pai é `flex`) */
  coluna?: boolean
  className?: string
  children: ReactNode
}) {
  const [foi, setFoi] = useState(false)
  const tela = useRef<HTMLDivElement>(null)
  const sair = useRef(aoSair)
  useEffect(() => {
    sair.current = aoSair
  })
  /* o foco entra na tela nova e volta para onde estava quando ela sai */
  useEffect(() => {
    if (!ativa) return
    const antes = document.activeElement as HTMLElement | null
    const caixa = tela.current
    if (caixa && !caixa.contains(antes)) caixa.focus({ preventScroll: true })
    return () => {
      if (
        antes?.isConnected &&
        (!document.activeElement || document.activeElement === document.body)
      )
        antes.focus({ preventScroll: true })
    }
  }, [ativa])
  useEffect(() => {
    if (!saindo) {
      setFoi(false)
      return
    }
    /* o mesmo tempo da saída em CSS; transitionend não chega se nada muda de fato */
    const t = window.setTimeout(() => setFoi(true), 170)
    return () => window.clearTimeout(t)
  }, [saindo])
  useEffect(() => {
    if (foi) sair.current?.()
  }, [foi])
  return (
    <div
      ref={tela}
      tabIndex={-1}
      onTouchStart={onBorda}
      inert={!ativa || saindo}
      className={cn(
        "mov absolute inset-0 z-10 bg-background outline-hidden",
        coluna && "lg:relative lg:inset-auto lg:z-auto lg:min-w-0 lg:flex-1",
        ENTRADA[modo],
        saindo && cn(SAIDA[modo], "duration-160"),
        className,
      )}
    >
      {children}
    </div>
  )
}
