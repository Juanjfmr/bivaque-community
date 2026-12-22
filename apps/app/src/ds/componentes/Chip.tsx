import type { ButtonHTMLAttributes, ReactNode, Ref } from "react"
import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

export type PropsChip = ButtonHTMLAttributes<HTMLButtonElement> & {
  on?: boolean | undefined
  icone?: NomeIcone | undefined
  /** abre uma folha em vez de ligar e desligar */
  menu?: boolean | undefined
  conta?: number | string | undefined
  contaNaOpcao?: number | undefined
  claro?: boolean | undefined
  ref?: Ref<HTMLButtonElement>
  children: ReactNode
}

/** Chip de filtro: liga e desliga com o check, ou abre uma folha (seta para baixo). */
export function Chip({
  on,
  icone,
  menu,
  conta,
  contaNaOpcao,
  claro,
  children,
  className,
  ...props
}: PropsChip) {
  return (
    <button
      type="button"
      aria-pressed={menu ? undefined : !!on}
      className={cn(
        "toque relative inline-flex h-9 flex-none items-center gap-1.5 rounded-pilula px-4 text-corpo-p font-medium whitespace-nowrap",
        /* área de toque de 48: a invisível cresce 6 px para cima e para baixo */
        "before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']",
        on
          ? "bg-primary pl-3 text-primary-foreground"
          : claro
            ? "bg-card text-foreground shadow-[inset_0_0_0_1px_var(--bv-linha)]"
            : "bg-background text-foreground shadow-[inset_0_0_0_1px_var(--bv-contorno)]",
        menu && "pr-2",
        className,
      )}
      {...props}
    >
      {icone ? (
        <Icon name={icone} className="-ml-0.5 text-subtitulo" />
      ) : (
        on && !menu && <Icon name="check" className="-ml-0.5 text-subtitulo" />
      )}
      <span>{children}</span>
      {conta != null && conta !== 0 && (
        <span
          className={cn(
            "num ml-0.5 grid h-5 min-w-5 place-items-center rounded-pilula px-1.5 text-legenda font-bold",
            on ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground",
          )}
        >
          {conta}
        </span>
      )}
      {contaNaOpcao != null && contaNaOpcao > 0 && (
        <span
          className={cn(
            "num text-rotulo font-normal",
            on ? "text-primary-foreground/80" : "text-muted-foreground",
          )}
        >
          {contaNaOpcao}
        </span>
      )}
      {menu && <Icon name="arrow_drop_down" className="-ml-0.5 text-subtitulo" />}
    </button>
  )
}
