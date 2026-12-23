import { type ReactNode, useId } from "react"
import { cn } from "../cn"
import { Forma } from "./Forma"
import { Icon, type NomeIcone } from "./Icon"

/** Opção de um toque, com ícone, título e uma linha de apoio. */
export function LinhaEscolha({
  icone,
  titulo,
  descricao,
  cartao,
  destaque,
  disabled,
  onClick,
}: {
  icone: NomeIcone
  titulo: string
  descricao?: string
  /** solta, com fundo próprio; sem isso, entra num GrupoEscolha */
  cartao?: boolean
  destaque?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  const id = useId()
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-labelledby={id}
      aria-describedby={descricao ? `${id}d` : undefined}
      className={cn(
        "toque flex min-h-16 w-full flex-wrap items-center gap-3 px-4 py-3 text-left disabled:opacity-50",
        cartao && "rounded-folha bg-card",
        cartao && descricao && "min-h-22",
        destaque && "bg-ceu/40",
      )}
    >
      <span className="relative grid size-11 flex-none place-items-center text-primary">
        <Forma
          nome="biscoito12"
          className={cn("absolute inset-0", destaque ? "text-ceu" : "text-secondary")}
        />
        <Icon
          name={icone}
          fill={destaque ?? false}
          className={cn("relative", destaque && "text-ceu-foreground")}
        />
      </span>
      <span className="grid min-w-0 flex-[1_1_5rem] gap-0.5 wrap-break-word">
        <span id={id} className="text-corpo font-semibold">
          {titulo}
        </span>
        {descricao && (
          <span id={`${id}d`} className="text-corpo-p text-muted-foreground">
            {descricao}
          </span>
        )}
      </span>
      <Icon name="chevron_right" className="ml-auto text-muted-foreground" />
    </button>
  )
}

export function GrupoEscolha({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-folha bg-card [&>*+*]:shadow-[inset_0_1px_0_var(--bv-linha)] [&>button]:focus-visible:relative [&>button]:focus-visible:z-10 [&>button]:focus-visible:rounded-folha [&>button]:focus-visible:outline-3 [&>button]:focus-visible:outline-ring">
      {children}
    </div>
  )
}
