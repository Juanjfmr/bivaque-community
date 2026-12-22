import { type ReactNode, type TouchEventHandler, useEffect, useState } from "react"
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
  className,
  children,
}: {
  modo?: "lado" | "foto" | "criar"
  ativa?: boolean
  saindo?: boolean
  aoSair?: () => void
  onBorda?: TouchEventHandler<HTMLDivElement>
  className?: string
  children: ReactNode
}) {
  const [foi, setFoi] = useState(false)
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
    if (foi) aoSair?.()
  }, [foi, aoSair])
  return (
    <div
      onTouchStart={onBorda}
      inert={!ativa || saindo}
      className={cn(
        "mov absolute inset-0 z-10 bg-background",
        ENTRADA[modo],
        saindo && cn(SAIDA[modo], "duration-160"),
        className,
      )}
    >
      {children}
    </div>
  )
}
