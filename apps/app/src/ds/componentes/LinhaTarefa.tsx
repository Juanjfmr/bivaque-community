import { Icon, type NomeIcone } from "./Icon"

/** Uma coisa que a pessoa pode começar agora: ícone em destaque, título e o porquê. */
export function LinhaTarefa({
  icone,
  titulo,
  texto,
  onClick,
}: {
  icone: NomeIcone
  titulo: string
  texto: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="toque flex w-full items-center gap-4 rounded-grande py-4 text-left"
    >
      <span
        aria-hidden="true"
        className="grid size-12 flex-none place-items-center rounded-grande bg-secondary text-secondary-foreground"
      >
        <Icon name={icone} />
      </span>
      <span className="min-w-0 flex-1 wrap-break-word">
        <b className="block text-corpo font-semibold">{titulo}</b>
        <span className="mt-0.5 block text-corpo-p text-muted-foreground">{texto}</span>
      </span>
      <Icon name="chevron_right" className="text-muted-foreground" />
    </button>
  )
}
