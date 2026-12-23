import { useId } from "react"
import { GrupoUnico, ItemUnico } from "../_primitivos/escolha"
import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

export type OpcaoCartao<T extends string> = {
  v: T
  t: string
  d?: string | undefined
  icone?: NomeIcone | undefined
}

/** Cartões de escolha: opções grandes com ícone, em 2 ou 3 colunas. */
export function CartoesDeEscolha<T extends string>({
  rotulo,
  ajudaTexto,
  valor,
  trocar,
  ops,
  colunas = 2,
  className,
}: {
  rotulo: string
  ajudaTexto?: string
  valor: T | null
  trocar: (v: T) => void
  ops: OpcaoCartao<T>[]
  colunas?: 2 | 3
  className?: string
}) {
  const id = useId()
  return (
    <GrupoUnico
      valor={valor}
      onChange={(v) => trocar(v as T)}
      aria-labelledby={id}
      className={cn("grid gap-2", className)}
    >
      <span id={id} className="text-corpo-p font-semibold">
        {rotulo}
      </span>
      <div
        className={cn(
          "grid gap-2",
          colunas === 2
            ? "grid-cols-[repeat(auto-fit,minmax(min(100%,max(8rem,calc(50%-var(--spacing)))),1fr))]"
            : "grid-cols-[repeat(auto-fit,minmax(min(100%,max(6rem,calc(33%-var(--spacing)*2))),1fr))]",
        )}
      >
        {ops.map((o) => {
          const on = valor === o.v
          return (
            <ItemUnico
              key={o.v}
              valor={o.v}
              className={cn(
                "toque relative flex min-h-16 flex-col items-start gap-1 rounded-medio border p-3 text-left wrap-break-word",
                on ? "border-primary bg-secondary" : "border-contorno",
              )}
            >
              {o.icone && (
                <Icon
                  name={o.icone}
                  fill={on}
                  className={on ? "text-primary" : "text-muted-foreground"}
                />
              )}
              <b className="text-corpo font-semibold">{o.t}</b>
              {o.d && <span className="text-legenda text-muted-foreground">{o.d}</span>}
              {on && (
                <Icon name="check_circle" fill className="absolute top-3 right-3 text-primary" />
              )}
            </ItemUnico>
          )
        })}
      </div>
      {ajudaTexto && <p className="text-corpo-p text-muted-foreground">{ajudaTexto}</p>}
    </GrupoUnico>
  )
}
