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
  return (
    <span className={cn("relative block size-full overflow-hidden", className)}>
      {/* a reserva fica por baixo: cobre a espera da foto e o erro */}
      {ilustracao && (
        <span className="absolute inset-0 grid place-items-center bg-(--bv-il-fundo)">
          <Ilustracao id={reserva} className="w-1/2 max-w-36" />
        </span>
      )}
      {src && !erro && (
        <img
          src={src}
          alt={titulo ?? ""}
          loading="lazy"
          decoding="async"
          onError={() => setErro(true)}
          className="relative size-full object-cover"
        />
      )}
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
  variante?: "trilho" | "grade" | "destaque"
  children?: ReactNode
}) {
  const foto = <FotoDesapego {...(fotos ? { fotos } : {})} {...(reserva ? { reserva } : {})} />
  const rotulo = precoTexto ?? rotuloDePreco(preco)
  if (variante === "destaque") {
    return (
      <article className={cn("relative h-full min-w-0", className)}>
        <button type="button" onClick={onAbrir} className="toque flex size-full flex-col text-left">
          <span className="relative block aspect-4/3 w-full grow overflow-hidden rounded-folha bg-card">
            {foto}
            <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-noite via-noite/75 to-transparent px-4 pt-16 pb-4 text-noite-foreground">
              {bairro && (
                <span className="block text-corpo-p font-semibold text-ceu">
                  Perto de você, em {bairro}
                </span>
              )}
              <b className="disp mt-1 block text-titulo-2 text-balance wrap-break-word">{titulo}</b>
              <span className="num block text-corpo">
                {[rotulo, ha].filter(Boolean).join(", ")}
              </span>
            </span>
          </span>
        </button>
        {children}
      </article>
    )
  }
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
