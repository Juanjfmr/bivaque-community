import type { ReactNode } from "react"
import { Icon } from "./Icon"

export type ListRowProps = {
  titulo: string
  subtitulo?: string
  /** Avatar, ícone ou miniatura à esquerda. */
  inicio?: ReactNode
  /** Badge, preço ou controle à direita. Sem ele e com `aoTocar`, mostra a seta. */
  fim?: ReactNode
  aoTocar?: () => void
}

/** Linha de lista: 56 px com uma linha, 68 com duas; tocável só por fundo, sem escala. */
export function ListRow({ titulo, subtitulo, inicio, fim, aoTocar }: ListRowProps) {
  const conteudo = (
    <>
      {inicio ? <span className="bv-row__inicio">{inicio}</span> : null}
      <span className="bv-row__texto">
        <span className="bv-title bv-row__titulo">{titulo}</span>
        {subtitulo ? <span className="bv-caption bv-row__subtitulo">{subtitulo}</span> : null}
      </span>
      {fim ?? (aoTocar ? <Icon nome="seguir" tamanho={20} /> : null)}
    </>
  )
  if (!aoTocar) {
    return (
      <div className="bv-row" data-linhas={subtitulo ? 2 : 1}>
        {conteudo}
      </div>
    )
  }
  return (
    <button
      type="button"
      className="bv-row"
      data-linhas={subtitulo ? 2 : 1}
      data-tocavel
      onClick={aoTocar}
    >
      {conteudo}
    </button>
  )
}
