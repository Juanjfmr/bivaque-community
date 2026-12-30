import { type ReactNode, useState } from "react"
import { cn } from "../cn"
import type { Negocio } from "../negocio"
import { Forma } from "./Forma"
import { Icon } from "./Icon"
import { Ilustracao } from "./Ilustracao"

const aquecidas = new Set<string>()

/** Aquece a imagem quando o dedo encosta (uma vez por sessão). */
export function preCarregar(src: string | undefined) {
  if (!src || aquecidas.has(src) || typeof Image === "undefined") return
  aquecidas.add(src)
  const img = new Image()
  img.decoding = "async"
  img.src = src
  void img.decode().catch(() => {})
}

export function capaDe(n: Pick<Negocio, "fotos">) {
  const primeira = n.fotos?.[0]
  return primeira?.tipo === "video" ? primeira.poster : primeira?.src
}

/** Miniatura do negócio: foto quando existe; senão a ilustração ou a forma com o ícone do tipo. */
export function Miniatura({
  negocio,
  tamanho = 88,
  semFoto,
  aoFalharImagem,
}: {
  negocio: Negocio
  tamanho?: 56 | 64 | 88 | 156
  /** substitui o desenho padrão quando não há foto */
  semFoto?: ReactNode
  /** a URL assinada pode ter vencido: quem lê a ficha decide reler */
  aoFalharImagem?: () => void
}) {
  const [falhou, setFalhou] = useState(false)
  const capa = capaDe(negocio)
  const lado = { 56: "size-14", 64: "size-16", 88: "size-22", 156: "size-39" }[tamanho]
  const quantas = negocio.fotos?.length ?? 0
  if (capa && !falhou) {
    const temVideo = negocio.fotos?.some((f) => f.tipo === "video")
    return (
      <span className={cn("relative block flex-none", lado)}>
        <img
          src={capa}
          onError={() => {
            setFalhou(true)
            aoFalharImagem?.()
          }}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="size-full rounded-grande bg-lona object-cover"
        />
        {quantas > 1 && tamanho >= 88 && (
          <span className="num absolute bottom-1.5 left-1.5 inline-flex min-h-6 items-center gap-1 rounded-pilula bg-black/60 pr-2 pl-1 text-legenda font-semibold text-white">
            <Icon name={temVideo ? "videocam" : "photo_library"} fill className="text-corpo-p" />
            {quantas}
          </span>
        )}
      </span>
    )
  }
  if (semFoto) {
    return (
      <span className={cn("block flex-none overflow-hidden rounded-grande", lado)}>{semFoto}</span>
    )
  }
  if (negocio.ilustracao && tamanho >= 88) {
    return (
      <span className={cn("block flex-none overflow-hidden rounded-grande", lado)}>
        <Ilustracao id={negocio.ilustracao} className="size-full" />
      </span>
    )
  }
  return (
    <span
      className={cn(
        "relative grid flex-none place-items-center rounded-grande bg-lona text-primary",
        lado,
      )}
      aria-hidden="true"
    >
      <Forma nome={negocio.forma ?? "biscoito12"} className="absolute size-[70%] text-secondary" />
      <Icon name={negocio.icone ?? "storefront"} className="relative text-titulo-2" />
    </span>
  )
}
