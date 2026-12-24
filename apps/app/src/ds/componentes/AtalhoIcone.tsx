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
      <span className="-mx-1 mt-1 min-h-8 text-center text-legenda leading-4 font-semibold text-balance">
        {titulo}
      </span>
    </button>
  )
}
