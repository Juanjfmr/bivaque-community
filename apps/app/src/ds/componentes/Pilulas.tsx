import { useEffect, useRef } from "react"
import { cn } from "../cn"
import { vibrar } from "../tokens/toque"
import { Icon, type NomeIcone } from "./Icon"

/** Pílulas de escolha única (lentes, filtros de busca, assuntos). */
export function Pilulas({
  ops,
  valor,
  onChange,
  rotulo,
  icones,
  className,
}: {
  ops: [valor: string, rotulo: string][]
  valor: string
  onChange: (v: string) => void
  rotulo: string
  icones?: Record<string, NomeIcone>
  className?: string
}) {
  const caixa = useRef<HTMLDivElement>(null)
  /* a opção escolhida fica sempre à vista, mesmo quando muda sozinha */
  useEffect(() => {
    const el = caixa.current
    const alvo = el?.querySelector<HTMLElement>(`[data-valor="${CSS.escape(valor)}"]`)
    if (!el || !alvo) return
    const a = alvo.getBoundingClientRect()
    const c = el.getBoundingClientRect()
    if (a.left < c.left + 12 || a.right > c.right - 12) el.scrollBy({ left: a.left - c.left - 20 })
  }, [valor])
  return (
    <div
      ref={caixa}
      role="radiogroup"
      aria-label={rotulo}
      className={cn("sem-barra flex gap-2 overflow-x-auto px-4 py-1.5", className)}
    >
      {ops.map(([k, t]) => {
        const on = k === valor
        const icone = icones?.[k]
        return (
          // biome-ignore lint/a11y/useSemanticElements: pílula é o alvo de toque
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={on}
            data-valor={k}
            onClick={() => {
              vibrar(6)
              onChange(k)
            }}
            className={cn(
              "toque relative inline-flex h-9 flex-none items-center gap-1.5 rounded-pilula px-4 text-corpo-p font-medium whitespace-nowrap",
              "before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']",
              on
                ? "bg-primary text-primary-foreground"
                : "bg-background text-foreground shadow-[inset_0_0_0_1px_var(--bv-contorno)]",
            )}
          >
            {icone && <Icon name={icone} fill={on} className="-ml-1 text-subtitulo" />}
            {t}
          </button>
        )
      })}
    </div>
  )
}
