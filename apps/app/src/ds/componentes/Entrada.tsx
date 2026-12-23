import type { ComponentProps } from "react"
import { cn } from "../cn"
import { useLigacaoDoCampo } from "./Campo"

export const CLASSE_ENTRADA =
  "min-h-12 w-full min-w-0 rounded-medio border border-contorno bg-card px-4 text-corpo text-foreground placeholder:text-muted-foreground aria-invalid:border-destructive disabled:opacity-50"

export type PropsEntrada = ComponentProps<"input">

/** Entrada de uma linha. O teclado certo vem de inputMode e enterKeyHint. */
export function Entrada({ className, ...props }: PropsEntrada) {
  const ligacao = useLigacaoDoCampo(props)
  return <input {...props} {...ligacao} className={cn(CLASSE_ENTRADA, className)} />
}
