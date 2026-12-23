import { cn } from "../cn"
import { vibrar } from "../tokens/toque"
import { Icon } from "./Icon"

/** Marcador de salvar. Ação repetida: responde ao toque, sem animação própria. */
export function BotaoSalvar({
  salvo,
  aoAlternar,
  className,
}: {
  salvo: boolean
  aoAlternar: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={salvo ? "Remover dos salvos" : "Salvar"}
      aria-pressed={salvo}
      onClick={(ev) => {
        ev.stopPropagation()
        vibrar(10)
        aoAlternar()
      }}
      className={cn(
        "toque grid size-12 flex-none place-items-center rounded-pilula",
        salvo ? "text-primary" : "text-muted-foreground",
        className,
      )}
    >
      <Icon name="bookmark" fill={salvo} />
    </button>
  )
}
