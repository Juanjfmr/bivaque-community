import { cva, type VariantProps } from "class-variance-authority"
import type { ButtonHTMLAttributes, MouseEvent } from "react"
import { cn } from "../cn"
import { CarregandoFormas } from "./Forma"
import { Icon, type NomeIcone } from "./Icon"

export const botaoIcone = cva(
  "toque relative grid flex-none place-items-center rounded-pilula text-titulo-3 *:max-h-8 *:max-w-8 disabled:text-muted-foreground",
  {
    variants: {
      variante: {
        texto: "bg-transparent text-foreground",
        tonal: "bg-secondary text-secondary-foreground",
        contorno: "bg-background text-foreground shadow-[inset_0_0_0_1px_var(--bv-contorno)]",
        principal: "bg-primary text-primary-foreground",
        vidro: "bg-background text-foreground",
        perigo: "bg-transparent text-fechado",
        sobreFoto: "bg-noite/65 text-noite-foreground backdrop-blur-md",
      },
      /* área de toque de 48 sempre: `p` desenha 36 dentro dela (borda transparente) */
      tamanho: {
        m: "size-12",
        g: "size-14",
        p: "size-12 border-6 border-transparent bg-clip-padding",
      },
    },
    defaultVariants: { variante: "texto", tamanho: "m" },
  },
)

export type PropsBotaoIcone = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> &
  VariantProps<typeof botaoIcone> & {
    icone: NomeIcone
    /** nome acessível obrigatório */
    rotulo: string
    preenchido?: boolean | undefined
    carregando?: boolean | undefined
    /** ponto de novidade no canto */
    ponto?: boolean | undefined
    /** bolinha de confirmação (ex.: aviso já enviado) */
    confirmado?: boolean | undefined
  }

export function BotaoIcone({
  variante,
  tamanho,
  icone,
  rotulo,
  preenchido,
  carregando,
  ponto,
  confirmado,
  className,
  type = "button",
  disabled,
  onClick,
  ...props
}: PropsBotaoIcone) {
  const tocar = (ev: MouseEvent<HTMLButtonElement>) => {
    if (carregando) ev.preventDefault()
    else onClick?.(ev)
  }
  return (
    <button
      type={type}
      aria-label={rotulo}
      aria-busy={carregando || undefined}
      disabled={disabled || carregando}
      className={cn(botaoIcone({ variante, tamanho }), className)}
      onClick={tocar}
      {...props}
    >
      {carregando ? (
        <CarregandoFormas className="size-5" cor="text-current" rotulo={rotulo} />
      ) : (
        <Icon name={icone} fill={preenchido ?? false} />
      )}
      {ponto && (
        <span
          className="absolute top-2.5 right-3 size-2.5 rounded-pilula bg-fechado ring-2 ring-background"
          aria-hidden="true"
        />
      )}
      {confirmado && (
        <span
          className="absolute right-1 bottom-1 grid size-4 place-items-center rounded-pilula bg-primary text-primary-foreground"
          aria-hidden="true"
        >
          <Icon name="done" className="text-legenda" />
        </span>
      )}
    </button>
  )
}
