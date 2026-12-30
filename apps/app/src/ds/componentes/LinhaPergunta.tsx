import type { ReactNode } from "react"

/** Uma pergunta na lista: o que perguntaram, a situação e, à direita, o que a tela puser. */
export function LinhaPergunta({
  titulo,
  detalhe,
  trecho,
  marca,
  miniatura,
  direita,
  onClick,
}: {
  titulo: string
  detalhe: string
  /** a resposta mais útil, em até duas linhas */
  trecho?: string | undefined
  /** "Sua pergunta", "Resolvida" */
  marca?: string | undefined
  /** o negócio que a resposta indica */
  miniatura?: ReactNode
  direita?: ReactNode
  onClick: () => void
}) {
  return (
    <div className="flex items-start gap-1">
      <button
        type="button"
        onClick={onClick}
        className="toque flex min-w-0 flex-1 items-start gap-4 rounded-grande py-4 text-left"
      >
        <span className="min-w-0 flex-1">
          {marca && (
            <span className="mb-1 block text-corpo-p font-semibold text-primary">{marca}</span>
          )}
          <b className="block text-corpo-g font-semibold text-pretty wrap-break-word">{titulo}</b>
          {trecho && (
            <span className="mt-1 line-clamp-2 text-muted-foreground wrap-break-word">
              {trecho}
            </span>
          )}
          <span className="mt-1 block text-corpo-p text-muted-foreground wrap-break-word">
            {detalhe}
          </span>
        </span>
        {miniatura}
      </button>
      {direita && <span className="-mr-3 flex-none pt-2">{direita}</span>}
    </div>
  )
}
