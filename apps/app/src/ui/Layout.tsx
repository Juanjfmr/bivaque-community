import type { ReactNode } from "react"

type Espaco = 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12 | 16

export function Container({
  largura = "lista",
  children,
}: {
  largura?: "lista" | "leitura" | "formulario"
  children: ReactNode
}) {
  return (
    <div className="bv-container" data-largura={largura}>
      {children}
    </div>
  )
}

/** Pilha vertical: o espaço entre filhos só vem da escala de tokens. */
export function Stack({ gap = 4, children }: { gap?: Espaco; children: ReactNode }) {
  return (
    <div className="bv-stack" data-gap={gap}>
      {children}
    </div>
  )
}

/** Linha horizontal que quebra; `rolar` vira trilho com rolagem (fileira de chips). */
export function Inline({
  gap = 2,
  rolar = false,
  children,
}: {
  gap?: Espaco
  rolar?: boolean
  children: ReactNode
}) {
  return (
    <div className="bv-inline" data-gap={gap} data-rolar={rolar || undefined}>
      {children}
    </div>
  )
}

/** Seção de tela: título h2, ação opcional à direita e conteúdo. */
export function Section({
  titulo,
  acao,
  children,
}: {
  titulo: string
  acao?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="bv-section">
      <header className="bv-section__topo">
        <h2 className="bv-h2">{titulo}</h2>
        {acao}
      </header>
      {children}
    </section>
  )
}
