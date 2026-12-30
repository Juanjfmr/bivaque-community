import { type ReactNode, useEffect, useRef } from "react"
import { cn } from "../cn"
import { useDisposicao } from "../disposicao"

/* o aviso rápido cabe embaixo de uma barra que terminou acima desta folga */
const FOLGA_DO_AVISO = 120

/** Do pé da janela até o topo da barra; no computador ela fica no fluxo e pode terminar antes. */
export function alturaDaAcao(topo: number, pe: number, janela: number): number {
  if (janela - pe > FOLGA_DO_AVISO) return 0
  return Math.max(0, Math.round(janela - topo))
}

/** Barra da ação principal de uma página, embaixo. No celular toma o lugar da navegação;
 *  a BarraNav some só da vista e continua dizendo a altura que o conteúdo reserva. */
export function BarraAcao({
  rotulo,
  compacta,
  children,
}: {
  rotulo: string
  /** caixa de escrever: fica no fluxo da página e cresce com o texto */
  compacta?: boolean
  children: ReactNode
}) {
  const { umaColuna } = useDisposicao()
  const barra = useRef<HTMLElement>(null)
  /* quanto a barra ocupa embaixo, para o aviso rápido não cobrir os botões */
  useEffect(() => {
    const caixa = barra.current
    if (caixa === null) return
    const raiz = document.documentElement.style
    const medir = () => {
      const { top, bottom } = caixa.getBoundingClientRect()
      const ocupa = alturaDaAcao(top, bottom, window.innerHeight)
      raiz.setProperty("--bv-altura-acao", `${ocupa}px`)
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(caixa)
    if (caixa.parentElement !== null) observador.observe(caixa.parentElement)
    window.addEventListener("resize", medir)
    window.addEventListener("scroll", medir, { capture: true, passive: true })
    return () => {
      observador.disconnect()
      window.removeEventListener("resize", medir)
      window.removeEventListener("scroll", medir, { capture: true })
      raiz.removeProperty("--bv-altura-acao")
    }
  }, [])
  useEffect(() => {
    if (!umaColuna) return
    const raiz = document.documentElement
    raiz.toggleAttribute("data-barra-acao", true)
    return () => {
      raiz.toggleAttribute("data-barra-acao", false)
    }
  }, [umaColuna])
  return (
    <section
      ref={barra}
      aria-label={rotulo}
      className={cn(
        "inset-x-0 bottom-0 z-40 bg-background shadow-[0_-1px_0_var(--bv-linha)]",
        umaColuna && !compacta ? "fixed" : "sticky",
      )}
    >
      <div
        className={cn(
          "mx-auto max-w-2xl",
          compacta
            ? "px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            : "flex min-h-20 items-center gap-2 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]",
        )}
      >
        {children}
      </div>
    </section>
  )
}
