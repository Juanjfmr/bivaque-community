import { useBusca } from "@/src/busca/consulta"
import { Botao } from "@/src/ds"
import { falaDe, servicoDaPergunta } from "@/src/perguntas/sugestoes"
import { LinhaDoNegocio } from "./LinhaDoNegocio"

/** Quem já resolve isso na cidade. Sem serviço reconhecido no texto, não chuta. */
function QuemPodeResolver({ texto }: { texto: string }) {
  const termo = servicoDaPergunta(texto)
  const busca = useBusca(termo)
  const negocios = (termo === "" ? [] : (busca.data?.negocios ?? []))
    .filter((negocio) => falaDe(negocio.nome, termo))
    .slice(0, 3)
  if (negocios.length === 0) return null
  return (
    <section aria-label="Enquanto isso, você pode chamar" className="pt-6">
      <h2 className="text-corpo font-semibold">Enquanto isso, você pode chamar</h2>
      <div className="divide-y divide-linha">
        {negocios.map((negocio) => (
          <LinhaDoNegocio key={negocio.id} negocio={negocio} />
        ))}
      </div>
    </section>
  )
}

/** Para quem perguntou: o que fazer enquanto espera. Para os outros: chamar quem sabe. */
export function SemResposta({
  propria,
  cidade,
  texto,
  enviar,
}: {
  propria: boolean
  cidade: string
  texto: string
  enviar: () => void
}) {
  if (!propria) {
    return (
      <div className="px-4 pt-6">
        <h2 className="disp text-titulo-3">Ninguém respondeu ainda</h2>
        <p className="text-corpo text-muted-foreground">Um nome já ajuda.</p>
        <Botao icone="share" className="mt-4" onClick={enviar}>
          Enviar para quem sabe
        </Botao>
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
      <QuemPodeResolver texto={texto} />
    </div>
  )
}
