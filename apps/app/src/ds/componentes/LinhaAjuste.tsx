import type { ReactNode } from "react"
import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

/** Linha de ajuste ou atalho: ícone, título, descrição e seta ou valor. */
export function LinhaAjuste({
  icone,
  titulo,
  desc,
  rotulo,
  onClick,
  variante = "normal",
  direita,
  atual = false,
  className,
}: {
  icone?: NomeIcone
  titulo: string
  desc?: string
  rotulo?: string
  onClick: () => void
  variante?: "normal" | "perigo"
  direita?: ReactNode
  /** item aberto no detalhe ao lado */
  atual?: boolean
  className?: string
}) {
  const perigo = variante === "perigo"
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={atual ? "true" : undefined}
      className={cn(
        "toque flex min-h-14 w-full flex-wrap items-center gap-3 px-4 py-3 text-left",
        perigo ? "text-destructive" : "text-foreground",
        atual && "bg-ceu",
        className,
      )}
    >
      {icone && <Icon name={icone} className={cn(!perigo && "text-primary")} />}
      <span className="min-w-0 flex-[1_1_5rem] wrap-break-word">
        <b className="block text-corpo font-semibold">{titulo}</b>
        {desc && (
          <span
            className={cn(
              "block text-corpo-p wrap-break-word",
              atual ? "text-ceu-foreground" : "text-muted-foreground",
            )}
          >
            {desc}
          </span>
        )}
      </span>
      {direita ??
        (rotulo ? (
          <span className="ml-auto text-corpo-p font-semibold text-primary">{rotulo}</span>
        ) : (
          <Icon name="chevron_right" className="ml-auto text-muted-foreground" />
        ))}
    </button>
  )
}
