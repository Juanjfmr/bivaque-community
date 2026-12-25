import type { ButtonHTMLAttributes } from "react"
import { cn } from "../cn"

/** Conteúdo livre que se toca inteiro: linha de resultado, fala de família, convite. */
export function AreaToque({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cn("toque min-h-12 w-full text-left", className)} {...props} />
  )
}
