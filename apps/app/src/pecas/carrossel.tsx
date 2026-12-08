import { type ReactNode, useRef } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import "./pecas.css"

/**
 * Carrossel horizontal (Lote 4, forma do Carousel do 21st.dev adaptada à pele
 * Paper-Cut): rolagem nativa com scroll-snap, setas de 44 px sobre as bordas e
 * respiro de 24 px nas pontas. Quem chama desenha cada item (cartão, foto) e
 * define a largura dele; a trilha só os enfileira e prende o ajuste.
 */
export function Carrossel({
  rotulo,
  rotuloAnterior = "Anterior",
  rotuloProximo = "Próximo",
  className,
  children,
}: {
  /** Nome acessível da região ("Destaques da sua cidade"). */
  rotulo: string
  rotuloAnterior?: string
  rotuloProximo?: string
  className?: string | undefined
  children: ReactNode
}) {
  const trilha = useRef<HTMLDivElement>(null)
  const rolar = (direcao: -1 | 1) => {
    const lista = trilha.current
    if (lista === null) return
    const item = lista.querySelector<HTMLElement>(":scope > *")
    const intervalo = Number.parseFloat(getComputedStyle(lista).columnGap || "0")
    const passo = item === null ? lista.clientWidth : item.offsetWidth + intervalo
    const reduzido =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    lista.scrollBy({ left: direcao * passo, behavior: reduzido ? "auto" : "smooth" })
  }
  return (
    <section
      aria-roledescription="carrossel"
      aria-label={rotulo}
      className={["pc-carrossel", className].filter(Boolean).join(" ")}
    >
      <div ref={trilha} className="pc-carrossel-trilha">
        {children}
      </div>
      <button
        type="button"
        className="pc-carrossel-botao"
        data-direcao="anterior"
        aria-label={rotuloAnterior}
        onClick={() => rolar(-1)}
      >
        <ChevronLeft aria-hidden="true" focusable="false" strokeWidth={1.75} />
      </button>
      <button
        type="button"
        className="pc-carrossel-botao"
        data-direcao="proximo"
        aria-label={rotuloProximo}
        onClick={() => rolar(1)}
      >
        <ChevronRight aria-hidden="true" focusable="false" strokeWidth={1.75} />
      </button>
    </section>
  )
}
