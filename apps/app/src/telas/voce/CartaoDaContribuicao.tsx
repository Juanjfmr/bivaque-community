import type { ReactNode } from "react"
import { Icon } from "@/src/ds"

/** O bloco de uma contribuição: a situação, o título que abre, os detalhes e as ações. */
export function CartaoDaContribuicao({
  etiqueta,
  titulo,
  aoAbrir,
  detalhe,
  children,
}: {
  etiqueta?: ReactNode
  titulo: string
  aoAbrir: () => void
  detalhe?: ReactNode
  children?: ReactNode
}) {
  return (
    <article className="grid min-w-0 gap-2 rounded-folha bg-card p-4">
      {etiqueta !== undefined && <div className="min-w-0">{etiqueta}</div>}
      <h2 className="min-w-0">
        <button
          type="button"
          onClick={aoAbrir}
          className="toque flex min-h-12 w-full items-center justify-between gap-3 text-left text-corpo font-semibold"
        >
          <span className="min-w-0 wrap-break-word">{titulo}</span>
          <Icon name="chevron_right" className="flex-none text-muted-foreground" />
        </button>
      </h2>
      {detalhe !== undefined && (
        <div className="min-w-0 text-corpo-p text-muted-foreground wrap-break-word">{detalhe}</div>
      )}
      {children}
    </article>
  )
}
