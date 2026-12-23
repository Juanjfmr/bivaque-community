import { useEffect, useRef } from "react"
import { GrupoUnico, ItemUnico } from "../_primitivos/escolha"
import { cn } from "../cn"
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
    <GrupoUnico
      ref={caixa}
      valor={valor}
      onChange={onChange}
      aria-label={rotulo}
      className={cn("sem-barra flex gap-2 overflow-x-auto px-4 lg:flex-wrap", className)}
    >
      {ops.map(([k, t]) => {
        const on = k === valor
        const icone = icones?.[k]
        return (
          <ItemUnico
            key={k}
            valor={k}
            data-valor={k}
            className={cn(
              "toque relative isolate inline-flex min-h-12 max-w-full flex-none items-center justify-center gap-1 rounded-pilula px-4 py-3 text-center text-corpo-p font-medium focus-visible:-outline-offset-3",
              "before:absolute before:inset-x-0 before:inset-y-1.5 before:-z-10 before:rounded-pilula before:content-['']",
              on
                ? "text-primary-foreground before:bg-primary"
                : "text-foreground before:bg-background before:shadow-[inset_0_0_0_1px_var(--bv-contorno)]",
            )}
          >
            {icone && <Icon name={icone} fill={on} className="-ml-1 text-subtitulo" />}
            {t}
          </ItemUnico>
        )
      })}
    </GrupoUnico>
  )
}
