import type { SVGProps } from "react"
import { cn } from "../cn"
import { ICONES, type NomeIcone } from "../icones.gerados"

export type { NomeIcone }

export type PropsIcon = Omit<SVGProps<SVGSVGElement>, "name" | "fill"> & {
  name: NomeIcone
  /** desenho preenchido (estado ligado) */
  fill?: boolean
  /** com rótulo o ícone vira imagem nomeada; sem ele é decorativo */
  rotulo?: string
}

/** Material Symbols Rounded em SVG. O tamanho segue o texto (1.5em): `text-titulo-3` aumenta o ícone. */
export function Icon({ name, fill = false, rotulo, className, ...props }: PropsIcon) {
  const [linha, cheio] = ICONES[name] as readonly [string, string?]
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: com rótulo vira imagem nomeada; sem rótulo fica oculto
    <svg
      viewBox="0 -960 960 960"
      data-icon={name}
      className={cn(
        "inline-block size-[1.5em] max-h-10 max-w-10 flex-none fill-current",
        className,
      )}
      focusable="false"
      {...(rotulo ? { role: "img", "aria-label": rotulo } : { "aria-hidden": true })}
      {...props}
    >
      <path d={fill ? (cheio ?? linha) : linha} />
    </svg>
  )
}
