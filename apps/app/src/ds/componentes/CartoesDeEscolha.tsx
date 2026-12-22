import { useId } from "react"
import { cn } from "../cn"
import { vibrar } from "../tokens/toque"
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
    <div role="radiogroup" aria-labelledby={id} className={cn("grid gap-2", className)}>
      <span id={id} className="text-corpo-p font-semibold">
        {rotulo}
      </span>
      <div className={cn("grid gap-2", colunas === 2 ? "grid-cols-2" : "grid-cols-3")}>
        {ops.map((o) => {
          const on = valor === o.v
          return (
            // biome-ignore lint/a11y/useSemanticElements: cartão de escolha inteiro é o alvo de toque
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                vibrar(8)
                trocar(o.v)
              }}
              className={cn(
                "toque relative flex min-h-16 flex-col items-start gap-1 rounded-medio border p-3 text-left",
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
            </button>
          )
        })}
      </div>
      {ajudaTexto && <p className="text-corpo-p text-muted-foreground">{ajudaTexto}</p>}
    </div>
  )
}
