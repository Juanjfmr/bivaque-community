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
        "toque relative isolate inline-flex min-h-12 max-w-full flex-none items-center justify-center gap-1 rounded-pilula px-4 py-3 text-center text-corpo-p font-medium",
        /* área de toque de 48; o desenho (36) é o `before`, recuado 6 px em cima e embaixo */
        "before:absolute before:inset-x-0 before:inset-y-1.5 before:-z-10 before:rounded-pilula before:content-['']",
        on
          ? "pl-3 text-primary-foreground before:bg-primary"
          : claro
            ? "text-foreground before:bg-card before:shadow-[inset_0_0_0_1px_var(--bv-linha)]"
            : "text-foreground before:bg-background before:shadow-[inset_0_0_0_1px_var(--bv-contorno)]",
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
      <span className="min-w-0 wrap-break-word">{children}</span>
      {conta != null && conta !== 0 && (
        <span
          className={cn(
            "num ml-0.5 grid min-h-5 min-w-5 place-items-center rounded-pilula px-1 text-legenda font-bold",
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
