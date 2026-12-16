import type { ButtonHTMLAttributes } from "react"
import { Icon, type NomeDoIcone } from "./Icon"

export type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "className" | "style" | "aria-label" | "children"
> & {
  icone: NomeDoIcone
  /** Obrigatório: o botão não tem texto visível. */
  rotulo: string
  ativo?: boolean
  layout?: string
}

export function IconButton({
  icone,
  rotulo,
  ativo = false,
  layout,
  type = "button",
  ...resto
}: IconButtonProps) {
  return (
    <button
      {...resto}
      type={type}
      className={["bv-icon-button", layout].filter(Boolean).join(" ")}
      aria-label={rotulo}
      aria-pressed={resto["aria-pressed"]}
      data-ativo={ativo || undefined}
    >
      <Icon nome={icone} peso={ativo ? "fill" : "regular"} />
    </button>
  )
}
