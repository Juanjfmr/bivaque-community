import type { Negocio } from "@/lib/dados/negocios"
import { ArteNome, CartaoVitrine, contar, Trilho } from "@/src/ds"
import { formaDaCategoria, iconeDaCategoria } from "@/src/inicio/categorias"
import { segmento } from "@/src/negocios/busca"
import { juntarNegocios, useNegocios } from "@/src/negocios/consulta"
import { daVilaPrimeiro, notaDaVila } from "@/src/negocios/vila"

/** Outros da mesma categoria. Sem dois ou mais, ou se a leitura falhar, o bloco não aparece. */
export function OutrosNegocios({
  negocio,
  abrir,
}: {
  negocio: Negocio
  abrir: (id: string) => void
}) {
  const consulta = useNegocios(negocio.categoria)
  const outros = daVilaPrimeiro(juntarNegocios(consulta.data?.pages ?? [])?.negocios ?? [])
    .filter((outro) => outro.id !== negocio.id)
    .slice(0, 8)
  if (outros.length < 2) return null
  return (
    <section aria-label="Se não responder, tente" className="mt-10">
      <h2 className="disp text-titulo-2 leading-7">Se não responder, tente</h2>
      <p className="mt-1 mb-3 text-corpo-p text-muted-foreground">
        Também em {negocio.categoriaNome}
      </p>
      <Trilho rotulo="Outros negócios" className="-mx-4">
        {outros.map((outro) => (
          <CartaoVitrine
            key={outro.id}
            baixo
            nome={outro.nome}
            detalhe={segmento(outro)}
            {...(outro.vila !== undefined
              ? { nota: notaDaVila(outro.vila) }
              : outro.indicacoes > 0
                ? {
                    nota: {
                      icone: "thumb_up" as const,
                      texto: contar(outro.indicacoes, "família indica", "famílias indicam"),
                    },
                  }
                : {})}
            semFoto={
              <ArteNome
                id={outro.id}
                nome={outro.nome}
                forma={formaDaCategoria(outro.categoria)}
                icone={iconeDaCategoria(outro.categoria)}
                className="absolute inset-0"
              />
            }
            onAbrir={() => abrir(outro.id)}
          />
        ))}
      </Trilho>
    </section>
  )
}
