import type { ReactNode } from "react"
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { AreaToque, Icon, Miniatura } from "@/src/ds"
import { segmento } from "@/src/negocios/busca"

const LIMITE = 3

/** Frases de famílias que indicaram, na abertura da lista. Nunca diz quem escreveu. */
export function QuemJaChamou({
  negocios,
  cidade,
  desenho,
  aoAbrir,
}: {
  negocios: readonly ResumoDoNegocio[]
  cidade: string
  /** o desenho de quem não tem foto */
  desenho: (negocio: ResumoDoNegocio) => ReactNode
  aoAbrir: (id: string) => void
}) {
  const falas = negocios.filter((negocio) => negocio.nota !== undefined).slice(0, LIMITE)
  if (falas.length === 0) return null
  return (
    <section aria-label="Quem já chamou, conta" className="px-4 pt-10">
      <h2 className="disp text-titulo-2">Quem já chamou, conta</h2>
      <div className="mt-1 divide-y divide-linha">
        {falas.map((negocio) => (
          <AreaToque
            key={negocio.id}
            onClick={() => aoAbrir(negocio.id)}
            className="block w-full rounded-grande py-4 text-left"
          >
            <span className="disp block text-titulo-3 text-pretty wrap-break-word">
              “{negocio.nota?.texto}”
            </span>
            <span className="mt-2 flex items-center gap-3">
              <Miniatura
                negocio={{
                  nome: negocio.nome,
                  tipo: segmento(negocio),
                  ...(negocio.foto === undefined
                    ? {}
                    : { fotos: [{ tipo: "foto", src: negocio.foto, largura: 56, altura: 56 }] }),
                }}
                tamanho={56}
                semFoto={desenho(negocio)}
              />
              <span className="min-w-0 flex-1 wrap-break-word">
                <span className="block text-corpo font-semibold">{negocio.nome}</span>
                <span className="block text-corpo-p text-muted-foreground">
                  {negocio.nota?.bairro
                    ? `Família de ${negocio.nota.bairro}`
                    : `Uma família de ${cidade}`}
                </span>
              </span>
              <Icon name="chevron_right" className="text-muted-foreground" />
            </span>
          </AreaToque>
        ))}
      </div>
    </section>
  )
}
