import { cn } from "../cn"
import { Icon } from "./Icon"

/** Cartão de pergunta na lista e no Explorar. */
export function CartaoPergunta({
  tag,
  titulo,
  respostas,
  ha,
  onClick,
  className,
}: {
  tag?: string
  titulo: string
  respostas: number
  ha?: string
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("toque block w-full rounded-folha bg-card p-4 text-left", className)}
    >
      {tag && <span className="text-legenda font-semibold text-primary">{tag}</span>}
      <b className="mt-0.5 block text-corpo font-semibold wrap-break-word">{titulo}</b>
      <span className="mt-2 flex flex-wrap items-center gap-3 text-rotulo font-normal text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Icon name="chat_bubble" className="text-corpo" />
          {respostas
            ? `${respostas} ${respostas === 1 ? "resposta" : "respostas"}`
            : "Sem resposta ainda"}
        </span>
        {ha && <span>{ha}</span>}
      </span>
    </button>
  )
}
