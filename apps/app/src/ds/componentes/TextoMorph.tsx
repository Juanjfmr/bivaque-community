import { cn } from "../cn"

/** Texto que troca de estado ("Salvar" -> "Salvo") com uma entrada curta. */
export function TextoMorph({ texto, className }: { texto: string; className?: string }) {
  return (
    <span className={cn("inline-flex overflow-hidden", className)}>
      <span
        key={texto}
        className="mov inline-block whitespace-nowrap starting:translate-y-1.5 starting:opacity-0"
      >
        {texto}
      </span>
    </span>
  )
}
