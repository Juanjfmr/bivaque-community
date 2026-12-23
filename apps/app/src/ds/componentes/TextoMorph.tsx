import { useState } from "react"
import { cn } from "../cn"

/** Falso na primeira montagem; verdadeiro a partir da primeira troca do valor. */
export function useTrocou(valor: unknown) {
  const [inicial] = useState(valor)
  const [trocou, setTrocou] = useState(false)
  if (!trocou && valor !== inicial) setTrocou(true)
  return trocou
}

/** Texto que troca de estado ("Salvar" -> "Salvo") com uma entrada curta. */
export function TextoMorph({ texto, className }: { texto: string; className?: string }) {
  const trocou = useTrocou(texto)
  return (
    <span className={cn("inline-flex min-w-0 overflow-hidden", className)}>
      <span
        key={texto}
        className={cn(
          "inline-block wrap-break-word",
          trocou && "mov starting:translate-y-1.5 starting:opacity-0",
        )}
      >
        {texto}
      </span>
    </span>
  )
}
