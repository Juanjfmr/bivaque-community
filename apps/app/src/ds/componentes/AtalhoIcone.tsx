import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

/** Atalho quadrado com ícone e nome, para grades de grupos. */
export function AtalhoIcone({
  icone,
  titulo,
  onClick,
  className,
}: {
  icone: NomeIcone
  titulo: string
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "toque flex min-w-0 flex-col items-center gap-1 rounded-grande text-center",
        className,
      )}
    >
      <span className="grid size-12 flex-none place-items-center rounded-grande bg-secondary text-primary">
        <Icon name={icone} className="text-titulo-3" />
      </span>
      <span className="max-w-full text-legenda font-semibold wrap-break-word">{titulo}</span>
    </button>
  )
}
