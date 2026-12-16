import type { HTMLAttributes, ReactNode } from "react"

export type CardProps = Omit<HTMLAttributes<HTMLElement>, "className" | "style"> & {
  /** `flat` no feed (borda, sem sombra); `raised` para destaque. */
  elevacao?: "flat" | "raised"
  /** `compacto` usa 12 px de respiro em vez de 16. */
  densidade?: "padrao" | "compacto"
  /** Elemento semântico: article no feed, section em blocos. */
  como?: "article" | "section" | "div"
  layout?: string
  children: ReactNode
}

export function Card({
  elevacao = "flat",
  densidade = "padrao",
  como: Elemento = "div",
  layout,
  children,
  ...resto
}: CardProps) {
  return (
    <Elemento
      {...resto}
      className={["bv-card", layout].filter(Boolean).join(" ")}
      data-elevacao={elevacao}
      data-densidade={densidade}
    >
      {children}
    </Elemento>
  )
}
