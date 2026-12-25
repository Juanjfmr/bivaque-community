import { type ReactNode, useEffect } from "react"
import { cn } from "../cn"
import { useDisposicao } from "../disposicao"

/** Barra da ação principal de uma página, embaixo. No celular toma o lugar da navegação;
 *  a BarraNav some só da vista e continua dizendo a altura que o conteúdo reserva. */
export function BarraAcao({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const { umaColuna } = useDisposicao()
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
      aria-label={rotulo}
      className={cn(
        "inset-x-0 bottom-0 z-40 bg-background shadow-[0_-1px_0_var(--bv-linha)]",
        umaColuna ? "fixed" : "sticky",
      )}
    >
      <div className="mx-auto flex min-h-20 max-w-2xl items-center gap-2 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </section>
  )
}
