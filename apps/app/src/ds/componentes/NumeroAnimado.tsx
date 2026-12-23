import { cn } from "../cn"
import { useTrocou } from "./TextoMorph"

/** Número que entra deslizando quando muda. */
export function NumeroAnimado({ valor, className }: { valor: number; className?: string }) {
  const texto = valor.toLocaleString("pt-BR")
  const trocou = useTrocou(valor)
  return (
    <span className={cn("num inline-flex overflow-hidden", className)}>
      <span
        key={texto}
        className={cn(
          "inline-block",
          trocou && "mov starting:-translate-y-full starting:opacity-0",
        )}
      >
        {texto}
      </span>
    </span>
  )
}
