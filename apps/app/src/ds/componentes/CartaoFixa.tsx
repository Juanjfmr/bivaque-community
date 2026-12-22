import { type ReactNode, useState } from "react"
import { Icon } from "./Icon"

/** Resposta que virou página: o trabalho de quem foi indicado e o assunto por cima. */
export function CartaoFixa({
  titulo,
  detalhe,
  foto,
  semFoto,
  onAbrir,
}: {
  titulo: string
  detalhe: string
  foto?: string
  semFoto?: ReactNode
  onAbrir: () => void
}) {
  const [falhou, falhar] = useState(false)
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="toque relative block h-53 w-62 flex-none overflow-hidden rounded-folha bg-noite text-left text-noite-foreground"
    >
      {foto && !falhou ? (
        <img
          src={foto}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => falhar(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        (semFoto ?? (
          <Icon
            name="holiday_village"
            fill
            className="absolute top-5 right-5 text-display text-ceu"
          />
        ))
      )}
      <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-noite via-noite/85 to-transparent px-4 pt-10 pb-4">
        <b className="disp line-clamp-2 text-titulo-3 font-bold text-balance">{titulo}</b>
        <span className="mt-1 block truncate text-corpo-p opacity-90">{detalhe}</span>
      </span>
    </button>
  )
}
