import { type ReactNode, useState } from "react"
import { cn } from "../cn"

const ALTURA = { baixa: "min-h-44", media: "min-h-52", alta: "min-h-60" } as const

/** Cartão do mural de negócios: a foto do trabalho ou a arte, com nome e tipo na base. */
export function CartaoMural({
  arte,
  foto,
  nome,
  tipo,
  altura = "media",
  onClick,
}: {
  arte: ReactNode
  /** cobre a arte; se não abrir, a arte volta */
  foto?: string | undefined
  nome: string
  tipo: string
  altura?: keyof typeof ALTURA
  onClick: () => void
}) {
  const [falhou, setFalhou] = useState<string | null>(null)
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "toque relative flex w-full min-w-0 flex-col justify-end overflow-hidden rounded-grande bg-noite text-left text-noite-foreground",
        ALTURA[altura],
      )}
    >
      <span className="absolute inset-0">
        {foto === undefined || falhou === foto ? (
          arte
        ) : (
          <img
            src={foto}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setFalhou(foto)}
            className="size-full bg-lona object-cover"
          />
        )}
      </span>
      <span className="relative block bg-linear-to-t from-noite via-noite/90 via-65% to-transparent px-3 pt-12 pb-3">
        <b className="block text-corpo leading-5 font-semibold wrap-break-word">{nome}</b>
        <span className="block text-rotulo font-normal opacity-90 wrap-break-word">{tipo}</span>
      </span>
    </button>
  )
}

const COLUNAS = [
  ["alta", "baixa", "media"],
  ["baixa", "alta", "media"],
] as const

/** Duas colunas de alturas desencontradas, quase de borda a borda. */
export function MuralDeNegocios<T extends { id: string }>({
  itens,
  children,
}: {
  itens: readonly T[]
  children: (item: T, altura: keyof typeof ALTURA) => ReactNode
}) {
  return (
    <div className="grid grid-cols-2 gap-2 px-2">
      {COLUNAS.map((alturas, coluna) => (
        <div key={alturas[0]} className="grid min-w-0 content-start gap-2">
          {itens
            .filter((_, i) => i % 2 === coluna)
            .map((item, i) => (
              <div key={item.id}>{children(item, alturas[i % 3] ?? "media")}</div>
            ))}
        </div>
      ))}
    </div>
  )
}
