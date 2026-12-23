import { type ReactNode, type UIEvent, useCallback, useState } from "react"
import { cn } from "../cn"
import { BotaoIcone } from "./BotaoIcone"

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
}: {
  titulo?: string
  onVoltar: () => void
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
      <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={onVoltar} />
      <span
        className={cn(
          "mov disp mr-auto min-w-0 wrap-break-word text-subtitulo",
          !rolado && "opacity-0",
        )}
        aria-hidden={!rolado}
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

export const TopoAba = BarraTopo
