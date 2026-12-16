import type { ButtonHTMLAttributes, ReactNode } from "react"
import { Icon, type NomeDoIcone } from "./Icon"

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "style"> & {
  variante?: "primary" | "secondary" | "soft" | "ghost" | "danger" | "danger-ghost"
  tamanho?: "sm" | "md" | "lg"
  /** idle → loading → done, com largura travada (sem pulo de layout). */
  status?: "idle" | "loading" | "done"
  fullWidth?: boolean
  iconStart?: NomeDoIcone
  iconEnd?: NomeDoIcone
  /** Só layout (margem, grid). Cor e tamanho vêm da variante. */
  layout?: string
  children: ReactNode
}

export function Button({
  variante = "primary",
  tamanho = "md",
  status = "idle",
  fullWidth = false,
  iconStart,
  iconEnd,
  layout,
  children,
  disabled,
  type = "button",
  ...resto
}: ButtonProps) {
  const ocupado = status === "loading"
  return (
    <button
      {...resto}
      type={type}
      className={["bv-button", layout].filter(Boolean).join(" ")}
      data-variante={variante}
      data-tamanho={tamanho}
      data-status={status}
      data-largura={fullWidth ? "total" : undefined}
      disabled={disabled}
      aria-disabled={ocupado || undefined}
      aria-busy={ocupado || undefined}
      onClick={ocupado ? undefined : resto.onClick}
    >
      <span className="bv-button__conteudo">
        {iconStart ? <Icon nome={iconStart} tamanho={20} /> : null}
        <span className="bv-label">{children}</span>
        {iconEnd ? <Icon nome={iconEnd} tamanho={20} /> : null}
      </span>
      {ocupado ? <span className="bv-button__spinner" aria-hidden="true" /> : null}
      {status === "done" ? (
        <span className="bv-button__feito">
          <Icon nome="confirmado" tamanho={20} />
        </span>
      ) : null}
      <span className="bv-sr" aria-live="polite">
        {status === "done" ? "Concluído" : ""}
      </span>
    </button>
  )
}
