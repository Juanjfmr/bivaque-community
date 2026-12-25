import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

/** Uma coisa que a pessoa pode começar agora: ícone em destaque, título e o porquê. */
export function LinhaTarefa({
  icone,
  titulo,
  texto,
  compacta = false,
  onClick,
}: {
  icone: NomeIcone
  titulo: string
  texto: string
  /** lista longa de sugestões, como no começo da busca */
  compacta?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "toque flex w-full items-center rounded-grande text-left",
        compacta ? "gap-3 py-3" : "gap-4 py-4",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid flex-none place-items-center rounded-grande bg-secondary text-secondary-foreground",
          compacta ? "size-11" : "size-12",
        )}
      >
        <Icon name={icone} />
      </span>
      <span className="min-w-0 flex-1 wrap-break-word">
        <b className="block text-corpo font-semibold">{titulo}</b>
        <span className={cn("block text-corpo-p text-muted-foreground", !compacta && "mt-0.5")}>
          {texto}
        </span>
      </span>
      <Icon name="chevron_right" className="text-muted-foreground" />
    </button>
  )
}
