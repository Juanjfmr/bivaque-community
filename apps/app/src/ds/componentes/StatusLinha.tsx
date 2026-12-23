import { Fragment } from "react"
import { cn } from "../cn"
import type { Atributo, Status } from "../negocio"

export function StatusLinha({
  st,
  className,
}: {
  st?: Status | null | undefined
  className?: string
}) {
  if (!st) return null
  return (
    <span className={className}>
      <span
        className={cn(
          "font-semibold",
          st.tom === "ok" && "text-ok",
          st.tom === "fim" && "text-aviso",
          st.tom === "fe" && "text-fechado",
        )}
      >
        {st.forte}
      </span>
      {st.resto && <span className="text-muted-foreground">{st.resto}</span>}
    </span>
  )
}

/** Horário e atributos numa linha só, separados por ponto. */
export function LinhaDeFatos({
  status,
  atributos = [],
}: {
  status?: Status | null | undefined
  atributos?: Atributo[] | undefined
}) {
  if (!status && atributos.length === 0) return null
  return (
    <span className="block text-corpo-p text-muted-foreground">
      <StatusLinha st={status} />
      {atributos.map((a, i) => (
        <Fragment key={a.texto}>
          {(status || i > 0) && " · "}
          <span className={a.destaque ? "font-medium text-primary" : undefined}>{a.texto}</span>
        </Fragment>
      ))}
    </span>
  )
}
