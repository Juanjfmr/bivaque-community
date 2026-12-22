import { Children, type ReactNode, useEffect, useRef, useState } from "react"
import { cn } from "../cn"

/** Trilho horizontal com encaixe (scroll-snap) e pontos da posição atual. */
export function Trilho({
  children,
  rotulo,
  className,
}: {
  children: ReactNode
  rotulo?: string
  className?: string
}) {
  const trilho = useRef<HTMLUListElement>(null)
  const [atual, setAtual] = useState(0)
  const [total, setTotal] = useState(0)
  const itens = Children.toArray(children)

  const medir = () => {
    const t = trilho.current
    if (!t) return
    const paginas = Math.max(1, Math.ceil(t.scrollWidth / Math.max(1, t.clientWidth)))
    const resto = t.scrollWidth - t.clientWidth
    setTotal(paginas)
    setAtual(resto > 0 ? Math.round((t.scrollLeft / resto) * (paginas - 1)) : 0)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: mede de novo quando muda a quantidade
  useEffect(() => {
    medir()
    const t = trilho.current
    if (!t) return
    const observador = new ResizeObserver(medir)
    observador.observe(t)
    return () => observador.disconnect()
  }, [itens.length])

  return (
    <div className={cn("min-w-0 pb-1", className)}>
      <ul
        ref={trilho}
        aria-label={rotulo}
        onScroll={medir}
        className="sem-barra flex snap-x snap-proximity scroll-pl-4 gap-3 overflow-x-auto overscroll-x-contain px-4"
      >
        {itens.map((filho, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: posição é a identidade no trilho
          <li key={i} className="flex-none snap-start">
            {filho}
          </li>
        ))}
      </ul>
      {total > 1 && (
        <div className="flex justify-center gap-1.5 pt-2.5" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: pontos fixos
            <span key={i} className="relative size-1.5">
              <span
                className={cn(
                  "mov absolute inset-0 rounded-pilula bg-primary",
                  i === atual ? "scale-x-[2.4]" : "opacity-30",
                )}
              />
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
