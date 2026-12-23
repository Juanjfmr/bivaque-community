import type { CSSProperties } from "react"
import { GrupoUnico, ItemUnico } from "../_primitivos/escolha"
import { cn } from "../cn"

export type OpcaoSegmentado = [valor: string, rotulo: string] | { valor: string; rotulo: string }

function par(o: OpcaoSegmentado): [string, string] {
  return Array.isArray(o) ? o : [o.valor, o.rotulo]
}

/** Escolha segmentada: 2 a 4 opções, com a pílula deslizando até a escolhida. */
export function Segmentado({
  ops,
  valor,
  onChange,
  rotulo,
  className,
}: {
  ops: OpcaoSegmentado[]
  valor: string
  onChange: (v: string) => void
  rotulo: string
  className?: string
}) {
  const itens = ops.map(par)
  const atual = itens.findIndex(([k]) => k === valor)
  return (
    <GrupoUnico
      valor={valor}
      onChange={onChange}
      aria-label={rotulo}
      className={cn(
        "rounded-folha bg-card p-1 shadow-[inset_0_0_0_1px_var(--bv-linha)]",
        className,
      )}
    >
      <div className="relative grid auto-cols-fr grid-flow-col">
        {atual >= 0 && (
          <span
            aria-hidden="true"
            className="mov absolute inset-y-0 left-0 w-(--largura) translate-x-(--posicao) rounded-pilula bg-primary"
            style={
              {
                "--largura": `${100 / itens.length}%`,
                "--posicao": `${atual * 100}%`,
              } as CSSProperties
            }
          />
        )}
        {itens.map(([k, t]) => (
          <ItemUnico
            key={k}
            valor={k}
            className={cn(
              "toque relative min-h-12 min-w-0 rounded-pilula px-1 py-2 text-corpo-p font-semibold wrap-break-word",
              valor === k ? "text-primary-foreground" : "text-foreground",
            )}
          >
            {t}
          </ItemUnico>
        ))}
      </div>
    </GrupoUnico>
  )
}
