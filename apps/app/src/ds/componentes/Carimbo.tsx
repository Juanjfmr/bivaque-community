import type { CSSProperties } from "react"
import { cn } from "../cn"
import { SeloB } from "./Selo"

/** Carimbo de indicação: o selo assenta uma vez. Trocar `batida` repete; `animar={false}` já nasce parado. */
export function Carimbo({
  batida,
  className,
  tamanho,
  animar = true,
  rotulo,
}: {
  batida: number | string
  className?: string
  tamanho: number
  animar?: boolean
  rotulo?: string
}) {
  return (
    <span
      className={cn("relative inline-block size-(--tamanho) flex-none", className)}
      style={{ "--tamanho": `${tamanho}px` } as CSSProperties}
      {...(rotulo ? { role: "img", "aria-label": rotulo } : { "aria-hidden": true })}
    >
      <span
        key={batida}
        className={cn(
          "mov absolute inset-0 block -rotate-9",
          animar && "starting:scale-125 starting:opacity-0",
        )}
      >
        <SeloB forma="sol" className="size-full" />
      </span>
    </span>
  )
}
