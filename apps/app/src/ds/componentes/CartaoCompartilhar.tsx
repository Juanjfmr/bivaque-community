import { type ReactNode, useState } from "react"
import { SeloB } from "./Selo"

/** A prévia do cartão que a pessoa manda: foto ou arte, nome, tipo e a marca com a cidade. */
export function CartaoCompartilhar({
  nome,
  detalhe,
  assinatura,
  foto,
  semFoto,
}: {
  nome: string
  detalhe: string
  /** "Bivaque · cidade", já escrito */
  assinatura: string
  foto?: string
  semFoto: ReactNode
}) {
  const [falhou, falhar] = useState(false)
  return (
    <article
      aria-label="Prévia do cartão"
      className="overflow-hidden rounded-folha bg-card shadow-[inset_0_0_0_1px_var(--bv-linha)]"
    >
      <div className="relative h-44 overflow-hidden bg-muted">
        {foto && !falhou ? (
          <img
            src={foto}
            alt=""
            onError={() => falhar(true)}
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          semFoto
        )}
      </div>
      <div className="p-4">
        <h3 className="disp line-clamp-3 text-titulo-3 wrap-break-word">{nome}</h3>
        <p className="mt-1 text-corpo-p text-muted-foreground wrap-break-word">{detalhe}</p>
        <p className="mt-3 flex items-center gap-2 text-corpo-p font-semibold text-primary">
          <SeloB className="size-6" />
          {assinatura}
        </p>
      </div>
    </article>
  )
}
