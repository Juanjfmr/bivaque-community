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
  className,
}: {
  icone: NomeIcone
  titulo: string
  desc?: string
  rotulo?: string
  onClick: () => void
  variante?: "normal" | "perigo"
  direita?: ReactNode
  className?: string
}) {
  const perigo = variante === "perigo"
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "toque flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left",
        perigo ? "text-destructive" : "text-foreground",
        className,
      )}
    >
      <Icon name={icone} className={cn(!perigo && "text-primary")} />
      <span className="min-w-0 flex-1 wrap-anywhere">
        <b className="block text-corpo font-semibold">{titulo}</b>
        {desc && (
          <span className="block text-corpo-p text-muted-foreground wrap-anywhere">{desc}</span>
        )}
      </span>
      {direita ??
        (rotulo ? (
          <span className="text-corpo-p font-semibold text-primary">{rotulo}</span>
        ) : (
          <Icon name="chevron_right" className="text-muted-foreground" />
        ))}
    </button>
  )
}
