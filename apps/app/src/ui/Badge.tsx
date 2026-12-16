import type { ReactNode } from "react"
import { Icon, type NomeDoIcone } from "./Icon"

export type BadgeProps = {
  tom?: "neutral" | "success" | "warning" | "danger" | "info"
  /** Estado nunca só por cor: success, warning e danger trazem ícone. */
  icone?: NomeDoIcone
  children: ReactNode
}

const ICONE_DO_TOM: Partial<Record<NonNullable<BadgeProps["tom"]>, NomeDoIcone>> = {
  success: "sucesso",
  warning: "atencao",
  danger: "erro",
}

export function Badge({ tom = "neutral", icone, children }: BadgeProps) {
  const simbolo = icone ?? ICONE_DO_TOM[tom]
  return (
    <span className="bv-badge" data-tom={tom}>
      {simbolo ? <Icon nome={simbolo} tamanho={16} /> : null}
      <span className="bv-nav">{children}</span>
    </span>
  )
}
