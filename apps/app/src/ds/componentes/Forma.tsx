import type { CSSProperties } from "react"
import { cn } from "../cn"
import { caminho, caminhoForma, FORMAS, misturar, type NomeForma } from "../formas"

/** Forma do Android 16 desenhada na cor do texto (currentColor). */
export function Forma({
  nome,
  className,
  style,
}: {
  nome: NomeForma
  className?: string
  style?: CSSProperties
}) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true">
      <path d={caminhoForma(nome)} fill="currentColor" />
    </svg>
  )
}

/** Carregamento: a forma gira. Com movimento reduzido, pulsa parada. */
export function CarregandoFormas({
  className,
  contido,
  rotulo = "Carregando",
  cor = "text-primary",
}: {
  className?: string
  contido?: boolean
  rotulo?: string
  cor?: string
}) {
  return (
    <span
      role="status"
      aria-label={rotulo}
      className={cn(
        "relative inline-grid place-items-center",
        contido && "rounded-pilula bg-secondary",
        className,
      )}
    >
      <Forma
        nome="biscoito9"
        className={cn(
          "animate-spin motion-reduce:animate-pulse",
          cor,
          contido ? "size-[62%]" : "size-full",
        )}
      />
    </span>
  )
}

/** Forma que acompanha o dedo (puxar para atualizar): do círculo à explosão, de 0 a 1. */
export function formaPuxando(p: number) {
  const t = Math.max(0, Math.min(1, p))
  return caminho(misturar(FORMAS.circulo, FORMAS.explosao, t), p * Math.PI * 0.75, 0.86)
}
