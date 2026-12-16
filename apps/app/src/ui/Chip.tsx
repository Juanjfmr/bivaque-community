import type { ButtonHTMLAttributes, ReactNode } from "react"
import { Icon } from "./Icon"

export type ChipProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "className" | "style" | "aria-pressed"
> & {
  selecionado: boolean
  layout?: string
  children: ReactNode
}

/** Filtro alternável: inativo em papel com borda; ativo em floresta sólida com check. */
export function Chip({ selecionado, layout, children, type = "button", ...resto }: ChipProps) {
  return (
    <button
      {...resto}
      type={type}
      className={["bv-chip", layout].filter(Boolean).join(" ")}
      aria-pressed={selecionado}
    >
      {selecionado ? <Icon nome="confirmado" tamanho={16} /> : null}
      <span className="bv-label">{children}</span>
    </button>
  )
}
