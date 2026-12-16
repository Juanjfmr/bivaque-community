import { rotuloDePreco } from "@/lib/formato"

export type PriceProps = {
  valor: number | null | undefined
  vendido?: boolean
  tamanho?: "md" | "lg"
}

export function Price({ valor, vendido = false, tamanho = "md" }: PriceProps) {
  return (
    <span className="bv-price" data-tamanho={tamanho} data-vendido={vendido || undefined}>
      {rotuloDePreco(valor, { vendido })}
    </span>
  )
}
