import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import "./pecas.css"

/**
 * Estado vazio de verdade (Lote 4, forma do Empty do 21st.dev adaptada à pele
 * Paper-Cut): não é o selo `Estado` ("o que já está feito"), é o lugar onde
 * ainda não há nada para mostrar — ícone, título, explicação curta e, quando
 * faz sentido, a ação que tira a pessoa dali. A ação é um slot: quem chama
 * passa a sua peça (`Botao`), com alvo de toque garantido de 44 px.
 */
export function Vazio({
  icone: Desenho,
  titulo,
  descricao,
  acao,
  className,
  headingLevel = "p",
}: {
  /** Ícone lucide do estado; enfeite, traço 1,75 como o resto da pele. */
  icone?: LucideIcon | undefined
  titulo: ReactNode
  descricao?: ReactNode
  /** Slot da ação (ex.: `<Botao>` de descobrir grupos). */
  acao?: ReactNode
  className?: string | undefined
  headingLevel?: "h2" | "h3" | "p"
}) {
  const Titulo = headingLevel
  return (
    <div className={["pc-vazio", className].filter(Boolean).join(" ")}>
      {Desenho ? (
        <span className="pc-vazio-icone" aria-hidden="true">
          <Desenho aria-hidden="true" focusable="false" strokeWidth={1.75} />
        </span>
      ) : null}
      <Titulo className="pc-vazio-titulo">{titulo}</Titulo>
      {descricao ? <p className="pc-vazio-descricao">{descricao}</p> : null}
      {acao ? <div className="pc-vazio-acao">{acao}</div> : null}
    </div>
  )
}
