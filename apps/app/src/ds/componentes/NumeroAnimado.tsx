import { cn } from "../cn"

/** Número que entra deslizando quando muda. */
export function NumeroAnimado({ valor, className }: { valor: number; className?: string }) {
  const texto = valor.toLocaleString("pt-BR")
  return (
    <span className={cn("num inline-flex overflow-hidden", className)}>
      <span key={texto} className="mov inline-block starting:-translate-y-full starting:opacity-0">
        {texto}
      </span>
    </span>
  )
}
