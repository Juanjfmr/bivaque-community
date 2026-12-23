import { cva, type VariantProps } from "class-variance-authority"
import { type ButtonHTMLAttributes, lazy, type MouseEvent, type ReactNode, Suspense } from "react"
import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"
import { TextoMorph } from "./TextoMorph"

// As formas do indicador de envio entram sob demanda: não pesam no JS inicial.
const CarregandoFormas = lazy(() =>
  import("./Forma").then((modulo) => ({ default: modulo.CarregandoFormas })),
)

export const botao = cva(
  "toque relative inline-flex max-w-full flex-none items-center justify-center gap-2 font-semibold select-none disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none aria-disabled:opacity-70",
  {
    variants: {
      variante: {
        principal: "bg-primary text-primary-foreground",
        tonal: "bg-secondary text-secondary-foreground",
        contorno: "bg-background text-foreground shadow-[inset_0_0_0_1px_var(--bv-contorno)]",
        texto: "bg-transparent text-primary disabled:bg-transparent",
        perigo: "bg-destructive text-background",
        ceu: "bg-ceu text-ceu-foreground",
      },
      tamanho: {
        /* `p` desenha 44 dentro de uma área de toque de 48 */
        p: "min-h-12 border-y-2 border-transparent bg-clip-padding px-3 text-corpo-p",
        m: "min-h-12 px-4 text-corpo",
        g: "min-h-14 px-6 text-corpo-g",
      },
      arredondado: {
        pilula: "rounded-pilula",
        bloco: "rounded-folha",
      },
      cheio: { true: "w-full", false: "" },
    },
    defaultVariants: { variante: "principal", tamanho: "m", arredondado: "pilula", cheio: false },
  },
)

export type PropsBotao = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> &
  VariantProps<typeof botao> & {
    icone?: NomeIcone | undefined
    iconeDireita?: NomeIcone | undefined
    /** mostra o indicador e bloqueia o envio duplo */
    carregando?: boolean | undefined
    textoCarregando?: string | undefined
    children?: ReactNode
  }

export function Botao({
  variante,
  tamanho = "m",
  arredondado,
  cheio,
  icone,
  iconeDireita,
  carregando,
  textoCarregando,
  className,
  children,
  disabled,
  type = "button",
  onClick,
  ...props
}: PropsBotao) {
  const texto = carregando
    ? (textoCarregando ?? (typeof children === "string" ? children : "Enviando…"))
    : children
  const tocar = (ev: MouseEvent<HTMLButtonElement>) => {
    if (carregando) ev.preventDefault()
    else onClick?.(ev)
  }
  return (
    <button
      type={type}
      className={cn(botao({ variante, tamanho, arredondado, cheio }), className)}
      disabled={disabled}
      aria-busy={carregando || undefined}
      onClick={tocar}
      {...props}
      /* carregando não usa `disabled`: o foco fica no botão */
      aria-disabled={carregando || props["aria-disabled"]}
    >
      {carregando ? (
        <Suspense fallback={null}>
          <CarregandoFormas className="size-5" cor="text-current" rotulo="Enviando" />
        </Suspense>
      ) : (
        icone && (
          <Icon
            name={icone}
            fill={variante === "principal" || variante === "ceu"}
            className="text-subtitulo"
          />
        )
      )}
      {typeof texto === "string" ? <TextoMorph texto={texto} /> : texto}
      {!carregando && iconeDireita && <Icon name={iconeDireita} className="text-subtitulo" />}
    </button>
  )
}
