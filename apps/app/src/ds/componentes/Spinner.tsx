import type { ComponentProps } from "react"
import { cn } from "../cn"
import { Icon } from "./Icon"

/** Espera dentro de botões e do visor (telas usam Esqueleto ou CarregandoFormas). */
export function Spinner({ className, ...props }: ComponentProps<"span">) {
  return (
    <span role="status" aria-label="Carregando" className={cn("inline-flex", className)} {...props}>
      <Icon
        name="progress_activity"
        className="animate-spin text-subtitulo motion-reduce:animate-pulse"
      />
    </span>
  )
}
