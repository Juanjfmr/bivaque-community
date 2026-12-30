import type { SVGProps } from "react"
import { cn } from "../cn"
import { ICONES_CHEIOS, type NomeIcone } from "../icones.gerados"
import iconesUrl from "../icones.svg?url"

export type { NomeIcone }

export type PropsIcon = Omit<SVGProps<SVGSVGElement>, "name" | "fill"> & {
  name: NomeIcone
  /** desenho preenchido (estado ligado) */
  fill?: boolean
  /** com rótulo o ícone vira imagem nomeada; sem ele é decorativo */
  rotulo?: string
}

const FORA_DO_PADRAO = /(?:^|\s)text-(?:display|legenda)(?:\s|$)/

/** Material Symbols Rounded em SVG, desenhado pelo sprite icones.svg. Mede 24 px, como no
 *  protótipo, e cresce com a fonte do aparelho; só `text-display` e `text-legenda` mudam a medida. */
export function Icon({ name, fill = false, rotulo, className, ...props }: PropsIcon) {
  const id = fill && ICONES_CHEIOS.has(name) ? `${name}-cheio` : name
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: com rótulo vira imagem nomeada; sem rótulo fica oculto
    <svg
      viewBox="0 0 960 960"
      data-icon={name}
      className={cn(
        "inline-block max-h-10 max-w-10 flex-none fill-current",
        FORA_DO_PADRAO.test(className ?? "") ? "size-[1em]" : "size-[min(1.5rem,0.75rem+12px)]",
        className,
      )}
      focusable="false"
      {...(rotulo ? { role: "img", "aria-label": rotulo } : { "aria-hidden": true })}
      {...props}
    >
      <use href={`${iconesUrl}#${id}`} />
    </svg>
  )
}
