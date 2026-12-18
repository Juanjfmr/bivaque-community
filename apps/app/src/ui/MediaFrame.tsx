import { useCallback, useState } from "react"
import { Icon } from "./Icon"

const DIMENSOES = {
  "4/3": [1200, 900],
  "16/9": [1600, 900],
  "3/2": [1200, 800],
  "1/1": [800, 800],
} as const

export type MediaFrameProps = {
  src: string | null | undefined
  /** Texto alternativo real; `""` só para imagem decorativa. */
  alt: string
  aspecto?: keyof typeof DIMENSOES
  /** `photo`: foto real do anúncio; `editorial`: ilustração sobre o papel. */
  tipo?: "photo" | "editorial"
  /** Imagem principal da tela (LCP): carrega já, sem lazy. */
  prioridade?: boolean
}

/**
 * Toda imagem do app passa por aqui: aspecto fixo (zero salto de layout),
 * skeleton enquanto carrega, entrada suave, e falha vira placeholder neutro —
 * nunca o alt vazando sobre o cartão nem ilustração fingindo ser a foto.
 */
export function MediaFrame({
  src,
  alt,
  aspecto = "4/3",
  tipo = "photo",
  prioridade = false,
}: MediaFrameProps) {
  const [estado, setEstado] = useState<"carregando" | "pronto" | "falhou">(
    src ? "carregando" : "falhou",
  )
  const [largura, altura] = DIMENSOES[aspecto]
  // A imagem pode falhar ou terminar antes do React ligar os eventos (cache,
  // 404 rápido): confere o estado real assim que o elemento monta.
  const conferir = useCallback((imagem: HTMLImageElement | null) => {
    if (!imagem?.complete) return
    setEstado(imagem.naturalWidth > 0 ? "pronto" : "falhou")
  }, [])
  return (
    <span className="bv-media" data-aspecto={aspecto} data-tipo={tipo} data-estado={estado}>
      {src && estado !== "falhou" ? (
        <img
          ref={conferir}
          className="bv-media__imagem"
          src={src}
          alt={alt}
          width={largura}
          height={altura}
          loading={prioridade ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={prioridade ? "high" : "auto"}
          onLoad={() => setEstado("pronto")}
          onError={() => setEstado("falhou")}
        />
      ) : null}
      {estado === "falhou" && tipo === "photo" ? (
        <span
          className="bv-media__falha bv-caption"
          role="img"
          aria-label={alt ? `${alt} (foto indisponível)` : "Foto indisponível"}
        >
          <Icon nome="foto" tamanho={24} />
          <span aria-hidden="true">Foto indisponível</span>
        </span>
      ) : null}
    </span>
  )
}
