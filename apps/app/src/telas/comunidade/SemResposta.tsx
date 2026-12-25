import { useBusca } from "@/src/busca/consulta"
import { Botao, contar } from "@/src/ds"
import type { NegocioEscolhido } from "@/src/perguntas/negocioDaResposta"
import { falaDe, servicoDaPergunta } from "@/src/perguntas/sugestoes"
import { LinhaDoNegocio, LinhaParaChamar } from "./LinhaDoNegocio"

/** Quem já resolve isso na cidade. Sem serviço reconhecido no texto, não chuta. */
function useQuemResolve(texto: string) {
  const termo = servicoDaPergunta(texto)
  const busca = useBusca(termo)
  return (termo === "" ? [] : (busca.data?.negocios ?? []))
    .filter((negocio) => falaDe(negocio.nome, termo))
    .slice(0, 3)
}

/** Para quem perguntou: o que fazer enquanto espera. Para os outros: chamar quem sabe. */
export function SemResposta({
  propria,
  cidade,
  texto,
  seguem,
  escolhido,
  aoEscolher,
  enviar,
}: {
  propria: boolean
  cidade: string
  texto: string
  /** famílias que seguem a pergunta */
  seguem: number
  escolhido: NegocioEscolhido | null
  aoEscolher: (negocio: NegocioEscolhido | null) => void
  enviar: () => void
}) {
  const negocios = useQuemResolve(texto)
  if (!propria) {
    return (
      <div className="px-4 pt-6">
        <h2 className="disp text-titulo-3">Ninguém respondeu ainda</h2>
        <p className="text-corpo text-muted-foreground">
          {seguem > 1 ? `${contar(seguem, "família quer", "famílias querem")} saber. ` : ""}
          Um nome já ajuda.
        </p>
        {negocios.length === 0 ? (
          <Botao icone="share" className="mt-4" onClick={enviar}>
            Enviar para quem sabe
          </Botao>
        ) : (
          <section aria-label="Já usou algum destes?" className="pt-6">
            <h2 className="text-corpo font-semibold">Já usou algum destes?</h2>
            <div className="divide-y divide-linha">
              {negocios.map((negocio) => {
                const marcado = escolhido?.id === negocio.id
                return (
                  <LinhaDoNegocio
                    key={negocio.id}
                    negocio={negocio}
                    acao={
                      <Botao
                        variante={marcado ? "principal" : "tonal"}
                        icone={marcado ? "check" : undefined}
                        aria-pressed={marcado}
                        aria-label={`Indicar ${negocio.nome}`}
                        onClick={() =>
                          aoEscolher(marcado ? null : { id: negocio.id, nome: negocio.nome })
                        }
                      >
                        {marcado ? "Escolhido" : "Indicar"}
                      </Botao>
                    }
                  />
                )
              })}
            </div>
          </section>
        )}
      </div>
    )
  }
  return (
    <div className="px-4 pt-6">
      <section className="rounded-folha bg-secondary p-4 text-secondary-foreground">
        <h2 className="disp text-titulo-3">
          As famílias {cidade === "" ? "da cidade" : `de ${cidade}`} já podem responder
        </h2>
        <p className="mt-1 text-corpo-p">
          A resposta chega nos seus avisos. Se conhece alguém que sabe, mande a pergunta.
        </p>
        <Botao icone="share" className="mt-3" onClick={enviar}>
          Enviar para alguém
        </Botao>
      </section>
      {negocios.length > 0 && (
        <section aria-label="Enquanto isso, você pode chamar" className="pt-6">
          <h2 className="text-corpo font-semibold">Enquanto isso, você pode chamar</h2>
          <div className="divide-y divide-linha">
            {negocios.map((negocio) => (
              <LinhaParaChamar key={negocio.id} negocio={negocio} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
