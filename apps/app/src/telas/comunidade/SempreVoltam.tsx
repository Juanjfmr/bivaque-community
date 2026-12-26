import { useQuery } from "@tanstack/react-query"
import { lerPerguntasQueVoltam, type PerguntaQueVolta } from "@/lib/dados/perguntas-que-voltam"
import { ArteNome, CartaoFixa, contar, TituloSecao, Trilho } from "@/src/ds"
import { formaDaCategoria, iconeDaCategoria } from "@/src/inicio/categorias"
import { escopoDaConta } from "@/src/sessao/cache"

export function detalheDaPergunta(pergunta: PerguntaQueVolta): string {
  if (pergunta.negocios > 0)
    return contar(pergunta.negocios, "contato indicado", "contatos indicados")
  if (pergunta.respostas > 0) return contar(pergunta.respostas, "resposta", "respostas")
  return "Resumo do Bivaque"
}

/** Só perguntas que existem na cidade. Sem nenhuma, ou sem leitura, a seção não aparece. */
export default function SempreVoltam({ abrir }: { abrir: (id: string) => void }) {
  const { data } = useQuery({
    queryKey: ["perguntas-que-voltam", escopoDaConta()],
    queryFn: ({ signal }) => lerPerguntasQueVoltam({ signal }),
    retry: false,
    // A foto do negócio tem endereço de cinco minutos.
    staleTime: 4 * 60_000,
  })
  if (data === undefined || data.length === 0) return null
  return (
    <section aria-label="Perguntas que sempre voltam" className="min-w-0">
      <TituloSecao
        titulo="Perguntas que sempre voltam"
        sub="Dúvidas da cidade que já têm resposta"
      />
      <Trilho rotulo="Perguntas que sempre voltam">
        {data.map((pergunta) => {
          const { negocio } = pergunta
          return (
            <CartaoFixa
              key={pergunta.id}
              titulo={pergunta.titulo}
              detalhe={detalheDaPergunta(pergunta)}
              {...(negocio?.foto ? { foto: negocio.foto } : {})}
              semFoto={
                negocio === null ? undefined : (
                  <ArteNome
                    id={negocio.id}
                    nome={negocio.nome}
                    forma={formaDaCategoria(negocio.categoria)}
                    icone={iconeDaCategoria(negocio.categoria)}
                    className="absolute inset-0"
                  />
                )
              }
              onAbrir={() => abrir(pergunta.id)}
            />
          )
        })}
      </Trilho>
    </section>
  )
}
