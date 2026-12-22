import { cn } from "../cn"
import { vibrar } from "../tokens/toque"
import { Icon } from "./Icon"

/** Coração de salvar desapego, sobre a foto. */
export function BotaoCoracao({
  on,
  onClick,
  className,
}: {
  on: boolean
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={on ? "Remover dos salvos" : "Salvar"}
      aria-pressed={on}
      onClick={(ev) => {
        ev.stopPropagation()
        vibrar(8)
        onClick()
      }}
      className={cn(
        "toque grid size-12 shrink-0 place-items-center rounded-pilula bg-black/55 text-white backdrop-blur",
        className,
      )}
    >
      <Icon name="favorite" fill={on} className="text-titulo-3" />
    </button>
  )
}
