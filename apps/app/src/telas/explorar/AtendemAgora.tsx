import type { ReactNode } from "react"
import type { NegocioAberto } from "@/lib/dados/inicio"
import { ArteNome, CartaoVitrine, TituloSecao, Trilho } from "@/src/ds"
import { formaDaCategoria, iconeDaCategoria, rotuloDaCategoria } from "@/src/inicio/categorias"
import { statusDoHorario } from "@/src/negocios/atendimento"

/** Quem está aberto neste momento, já na ordem do servidor. Carrega à parte da abertura. */
export default function AtendemAgora({
  negocios,
  abrir,
}: {
  negocios: readonly NegocioAberto[]
  abrir: (id: string) => void
}): ReactNode {
  return (
    <section aria-label="Atendem agora" className="min-w-0">
      <TituloSecao
        titulo="Atendem agora"
        sub="Quem informou o horário e está aberto neste momento"
      />
      <Trilho rotulo="Atendem agora">
        {negocios.map((negocio) => {
          const { forte, resto = "" } = statusDoHorario(negocio, negocio.categoria)
          return (
            <CartaoVitrine
              key={negocio.id}
              baixo
              nome={negocio.nome}
              detalhe={rotuloDaCategoria(negocio.categoria)}
              nota={{ icone: "schedule", texto: `${forte}${resto}` }}
              semFoto={
                <ArteNome
                  id={negocio.id}
                  nome={negocio.nome}
                  forma={formaDaCategoria(negocio.categoria)}
                  icone={iconeDaCategoria(negocio.categoria)}
                  className="absolute inset-0"
                />
              }
              onAbrir={() => abrir(negocio.id)}
            />
          )
        })}
      </Trilho>
    </section>
  )
}
