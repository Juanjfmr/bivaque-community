import { cva, type VariantProps } from "class-variance-authority"
import type { HTMLAttributes } from "react"
import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

const etiqueta = cva(
  "inline-flex h-6 items-center gap-1 rounded-pilula px-2 text-legenda font-semibold whitespace-nowrap",
  {
    variants: {
      tom: {
        neutra: "bg-muted text-muted-foreground",
        primaria: "bg-secondary text-secondary-foreground",
        ceu: "bg-ceu text-ceu-foreground",
        sucesso: "bg-secondary text-ok",
        perigo: "bg-muted text-fechado",
        contorno: "bg-background text-foreground shadow-[inset_0_0_0_1px_var(--bv-contorno)]",
      },
    },
    defaultVariants: { tom: "neutra" },
  },
)

export type PropsEtiqueta = HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof etiqueta> & { icone?: NomeIcone | undefined }

/** Etiqueta curta: contagem, categoria, "Novo", "Você" e estado de envio. */
export function Etiqueta({ tom, icone, className, children, ...props }: PropsEtiqueta) {
  return (
    <span className={cn(etiqueta({ tom }), className)} {...props}>
      {icone && <Icon name={icone} className="text-corpo-p" />}
      {children}
    </span>
  )
}
