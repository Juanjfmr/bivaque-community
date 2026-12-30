import type { ReactNode } from "react"
import { cn } from "../cn"

/** O mesmo espaçamento e o mesmo formato de bloco em todas as listas. */
export function Lista({
  children,
  variante = "cartoes",
  className,
}: {
  children: ReactNode
  /** `soltas`: linhas direto no fundo, sem o bloco em volta */
  variante?: "cartoes" | "linhas" | "blocos" | "soltas"
  className?: string
}) {
  return (
    <div
      className={cn(
        variante === "cartoes"
          ? "flex flex-col gap-2 px-4"
          : cn("mx-4 divide-y divide-linha", variante !== "soltas" && "rounded-folha bg-card"),
        className,
      )}
    >
      {children}
    </div>
  )
}
