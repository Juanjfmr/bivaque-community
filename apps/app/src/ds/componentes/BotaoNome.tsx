import { cn } from "../cn"

/** O nome de uma pessoa que abre o perfil dela, com área de toque própria. */
export function BotaoNome({
  nome,
  onClick,
  className,
}: {
  nome: string
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${nome}, ver perfil`}
      className={cn(
        "toque -mx-2 inline-flex min-h-12 min-w-12 items-center rounded-medio px-2 text-left font-semibold text-foreground underline underline-offset-4",
        className,
      )}
    >
      <span className="min-w-0 wrap-break-word">{nome}</span>
    </button>
  )
}
