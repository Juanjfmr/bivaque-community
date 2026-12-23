import { type ReactNode, useState } from "react"
import { rotuloDePreco } from "../../../lib/formato"
import { cn } from "../cn"
import { Icon } from "./Icon"
import { Ilustracao, type NomeIlustracao } from "./Ilustracao"

/** Foto do desapego, com ilustração de reserva quando não há imagem ou ela falha. */
export function FotoDesapego({
  fotos,
  reserva = "casa",
  titulo,
  className,
  ilustracao = true,
}: {
  fotos?: string[]
  reserva?: NomeIlustracao
  titulo?: string
  className?: string
  ilustracao?: boolean
}) {
  const [erro, setErro] = useState(false)
  const src = fotos?.[0]
  if (src && !erro) {
    return (
      <img
        src={src}
        alt={titulo ?? ""}
        loading="lazy"
        decoding="async"
        onError={() => setErro(true)}
        className={cn("size-full object-cover", className)}
      />
    )
  }
  if (!ilustracao) return null
  return (
    <span className={cn("grid size-full place-items-center bg-(--bv-il-fundo)", className)}>
      <Ilustracao id={reserva} className="w-1/2 max-w-36" />
    </span>
  )
}

/** Cartão de desapego: no trilho do Explorar ou na grade da Comunidade. */
export function CartaoDesapego({
  titulo,
  preco,
  precoTexto,
  bairro,
  naVila,
  ha,
  fotos,
  reserva,
  onAbrir,
  className,
  variante = "trilho",
  children,
}: {
  titulo: string
  /** em reais; 0 é doação */
  preco: number
  /** rótulo pronto do preço (ex.: "Doação"), quando a tela tem a própria regra */
  precoTexto?: string
  bairro?: string
  naVila?: boolean
  ha?: string
  fotos?: string[]
  reserva?: NomeIlustracao
  onAbrir: () => void
  className?: string
  variante?: "trilho" | "grade"
  children?: ReactNode
}) {
  const foto = <FotoDesapego {...(fotos ? { fotos } : {})} {...(reserva ? { reserva } : {})} />
  const rotulo = precoTexto ?? rotuloDePreco(preco)
  if (variante === "trilho") {
    return (
      <button
        type="button"
        onClick={onAbrir}
        className={cn(
          "toque flex w-[min(9.25rem,calc(100vw-4rem))] flex-none flex-col text-left",
          className,
        )}
      >
        <span className="block aspect-square w-full overflow-hidden rounded-grande bg-muted">
          {foto}
        </span>
        <b className="num mt-2 text-corpo leading-5 font-bold">{rotulo}</b>
        <span className="text-corpo-p wrap-break-word">{titulo}</span>
        {bairro && (
          <span className="text-legenda text-muted-foreground wrap-break-word">{bairro}</span>
        )}
      </button>
    )
  }
  return (
    <article className={cn("relative mb-4 break-inside-avoid", className)}>
      <button type="button" onClick={onAbrir} className="toque block w-full text-left">
        <span className="block aspect-4/5 w-full overflow-hidden rounded-folha bg-card">
          {foto}
        </span>
        <b className="num mt-2 block text-subtitulo font-bold">{rotulo}</b>
        <span className="text-corpo leading-snug font-medium wrap-break-word">{titulo}</span>
        {bairro && (
          <span className="mt-1 flex items-center gap-1 text-legenda text-muted-foreground">
            {naVila && <Icon name="holiday_village" fill className="text-legenda text-primary" />}
            {bairro}
            {ha ? ` · ${ha}` : ""}
          </span>
        )}
      </button>
      {children}
    </article>
  )
}
