import type { ReactNode } from "react"
import { Icon, type NomeDoIcone } from "./Icon"

export type EmptyStateProps = {
  titulo: string
  descricao?: string
  icone?: NomeDoIcone
  /** Sempre uma saída clara (um Button ou TextLink). */
  acao: ReactNode
  variante?: "compact" | "full"
}

export function EmptyState({ titulo, descricao, icone, acao, variante = "full" }: EmptyStateProps) {
  if (variante === "compact") {
    return (
      <div className="bv-empty" data-variante="compact">
        <p className="bv-body-sm">{titulo}</p>
        {acao}
      </div>
    )
  }
  return (
    <div className="bv-empty" data-variante="full">
      {icone ? <Icon nome={icone} tamanho={32} /> : null}
      <h2 className="bv-h2">{titulo}</h2>
      {descricao ? <p className="bv-body bv-empty__descricao">{descricao}</p> : null}
      {acao}
    </div>
  )
}
