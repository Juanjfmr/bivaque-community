import { type ReactNode, type UIEvent, useCallback, useEffect, useRef, useState } from "react"
import { cn } from "../cn"
import { BotaoIcone } from "./BotaoIcone"
import type { NomeIcone } from "./Icon"

const SOMBRA = "shadow-[0_1px_0_var(--bv-linha)]"

/** Barra do topo das abas: o título pequeno aparece quando a tela rola. */
export function BarraTopo({
  titulo,
  rolado,
  esquerda,
  direita,
  children,
}: {
  titulo: string
  rolado: boolean
  esquerda?: ReactNode
  direita?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className={cn("vidro sticky inset-x-0 top-0 z-20", rolado && SOMBRA)}>
      <div className="flex min-h-16 items-center gap-1 pr-1 pl-4">
        {esquerda}
        <h1
          className={cn(
            "mov disp mr-auto min-w-0 wrap-break-word text-titulo-3",
            !rolado && "translate-y-1.5 opacity-0",
          )}
        >
          {titulo}
        </h1>
        {direita}
      </div>
      {children}
    </header>
  )
}

/** Barra de voltar das telas empilhadas: título compacto aparece ao rolar. */
export function BarraVoltar({
  titulo,
  onVoltar,
  direita,
  rolado,
  rotulo = "Voltar",
  icone = "arrow_back",
}: {
  titulo?: string
  onVoltar: () => void
  /** nome acessível do botão, quando diz para onde volta */
  rotulo?: string
  icone?: NomeIcone
  direita?: ReactNode
  rolado?: boolean
}) {
  return (
    <div
      className={cn(
        "vidro sticky inset-x-0 top-0 z-20 flex min-h-16 items-center gap-1 px-1",
        rolado && SOMBRA,
      )}
    >
      <BotaoIcone icone={icone} rotulo={rotulo} onClick={onVoltar} />
      <span
        className={cn(
          "mov disp mr-auto min-w-0 flex-1 truncate text-subtitulo",
          !rolado && "opacity-0",
        )}
        /* repete o título da página: quem usa leitor de tela já ouviu */
        aria-hidden="true"
      >
        {titulo}
      </span>
      {direita}
    </div>
  )
}

export function useRolado(limite = 24) {
  const [rolado, setRolado] = useState(false)
  const onScroll = useCallback(
    (ev: UIEvent<HTMLElement>) => setRolado(ev.currentTarget.scrollTop > limite),
    [limite],
  )
  return [rolado, onScroll] as const
}

/** Diz se a marca já saiu por cima da tela (ou passou para baixo da barra, com `sobABarra`):
 *  serve quando quem rola é a moldura. */
export function usePassou(sobABarra = false) {
  const marca = useRef<HTMLSpanElement>(null)
  const [passou, setPassou] = useState(false)
  useEffect(() => {
    const alvo = marca.current
    if (alvo === null || typeof IntersectionObserver === "undefined") return
    const opcoes = sobABarra ? { rootMargin: "-64px 0px 0px 0px" } : {}
    const observador = new IntersectionObserver(([entrada]) => {
      if (entrada === undefined) return
      setPassou(!entrada.isIntersecting && entrada.boundingClientRect.top < window.innerHeight / 2)
    }, opcoes)
    observador.observe(alvo)
    return () => observador.disconnect()
  }, [sobABarra])
  return [marca, passou] as const
}

export const TopoAba = BarraTopo
