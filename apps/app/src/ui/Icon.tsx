import { ICONES, type NomeDoIcone } from "./icones/gerados"

export type { NomeDoIcone }

export type IconProps = {
  nome: NomeDoIcone
  /** `fill` em aba ativa e item salvo; `regular` no resto. */
  peso?: "regular" | "fill"
  /** Tamanho em px (padrão 24). */
  tamanho?: 16 | 20 | 24 | 32
  /** Sem rótulo, o ícone é decorativo (aria-hidden). */
  rotulo?: string
}

export function Icon({ nome, peso = "regular", tamanho = 24, rotulo }: IconProps) {
  return (
    <svg
      className="bv-icon"
      viewBox="0 -960 960 960"
      width={tamanho}
      height={tamanho}
      fill="currentColor"
      aria-hidden={rotulo ? undefined : true}
      role={rotulo ? "img" : undefined}
      aria-label={rotulo}
      focusable="false"
    >
      <path d={ICONES[nome][peso]} />
    </svg>
  )
}
