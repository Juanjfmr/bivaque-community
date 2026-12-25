import type { ReactNode } from "react"

/** Uma pergunta na lista: o que perguntaram, a situação e, à direita, o que a tela puser. */
export function LinhaPergunta({
  titulo,
  detalhe,
  marca,
  direita,
  onClick,
}: {
  titulo: string
  detalhe: string
  /** "Sua pergunta", "Resolvida" */
  marca?: string | undefined
  direita?: ReactNode
  onClick: () => void
}) {
  return (
    <div className="flex items-start gap-1">
      <button
        type="button"
        onClick={onClick}
        className="toque block min-w-0 flex-1 rounded-grande py-4 text-left"
      >
        {marca && (
          <span className="mb-1 block text-corpo-p font-semibold text-primary">{marca}</span>
        )}
        <b className="block text-corpo-g font-semibold text-pretty wrap-break-word">{titulo}</b>
        <span className="mt-1 block text-corpo-p text-muted-foreground wrap-break-word">
          {detalhe}
        </span>
      </button>
      {direita && <span className="-mr-3 flex-none pt-2">{direita}</span>}
    </div>
  )
}
