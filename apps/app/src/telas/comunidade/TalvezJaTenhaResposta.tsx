import { useNavigate } from "@tanstack/react-router"
import { type ReactNode, useEffect, useState } from "react"
import { useBusca } from "@/src/busca/consulta"
import { termoAceito } from "@/src/busca/termo-url"
import { rotuloDoPreco } from "@/src/desapegos/anuncio"
import { abrirAnuncio } from "@/src/desapegos/navegacao"
import { AreaToque, FotoDesapego, Icon } from "@/src/ds"
import { abrirPergunta } from "@/src/perguntas/navegacao"
import { coisaDoTexto, ehPedido, falaDe, servicoDaPergunta } from "@/src/perguntas/sugestoes"
import { LinhaDoNegocio } from "./LinhaDoNegocio"

/** O texto parado por um instante: a busca não corre a cada tecla. */
export function useTextoParado(texto: string, espera = 350): string {
  const [parado, setParado] = useState(texto)
  useEffect(() => {
    const relogio = window.setTimeout(() => setParado(texto), espera)
    return () => window.clearTimeout(relogio)
  }, [texto, espera])
  return parado
}

function Linha({
  aoAbrir,
  inicio,
  children,
}: {
  aoAbrir: () => void
  inicio?: ReactNode
  children: ReactNode
}) {
  return (
    <AreaToque onClick={aoAbrir} className="flex min-h-16 items-center gap-3 py-2 text-corpo-p">
      {inicio}
      <span className="min-w-0 flex-1">{children}</span>
      <Icon name="chevron_right" />
    </AreaToque>
  )
}

/**
 * Enquanto a pessoa escreve: o que já foi respondido, quem já resolve e, para
 * "Procuro…", o que já está à venda. É uma ajuda: sem resultado ou sem
 * internet, some e a pergunta segue igual.
 */
export function TalvezJaTenhaResposta({ texto }: { texto: string }) {
  const navegar = useNavigate()
  const parado = useTextoParado(texto.trim())
  const curto = parado.length < 5
  const pedido = ehPedido(parado)
  const coisa = pedido ? coisaDoTexto(parado) : ""
  const servico = curto ? "" : servicoDaPergunta(parado)
  const conversas = useBusca(curto ? "" : (termoAceito(parado) ?? ""))
  const achados = useBusca(curto ? "" : (termoAceito(pedido ? coisa : servico) ?? ""))

  if (curto) return null
  const pergunta = conversas.data?.perguntas.find((item) => item.respostas > 0)
  const anuncios =
    coisa === ""
      ? []
      : (achados.data?.anuncios ?? [])
          .filter((anuncio) => anuncio.tipo === "item" && falaDe(anuncio.title, coisa))
          .slice(0, 2)
  const negocios =
    servico === ""
      ? []
      : (achados.data?.negocios ?? [])
          .filter((negocio) => falaDe(negocio.nome, servico))
          .slice(0, 2)
  if (pergunta === undefined && anuncios.length + negocios.length === 0) return null
  const titulo = anuncios.length > 0 ? "Uma família já está vendendo" : "Talvez já tenha resposta"

  return (
    <section
      aria-label={titulo}
      className="mov rounded-folha bg-secondary px-4 py-3 text-secondary-foreground starting:opacity-0"
    >
      <h3 className="text-corpo font-semibold">{titulo}</h3>
      <div className="divide-y divide-linha">
        {pergunta !== undefined && (
          <Linha
            aoAbrir={() => void abrirPergunta({ navegar, id: pergunta.id, origem: "/perguntar" })}
          >
            <span className="line-clamp-2">{pergunta.title}</span>
            <b className="block font-semibold">
              {pergunta.respostas === 1 ? "Ver a resposta" : `Ver ${pergunta.respostas} respostas`}
            </b>
          </Linha>
        )}
        {anuncios.map((anuncio) => (
          <Linha
            key={anuncio.id}
            aoAbrir={() => void abrirAnuncio({ navegar, id: anuncio.id, origem: "/comunidade" })}
            inicio={
              <span className="block size-12 flex-none overflow-hidden rounded-medio bg-muted">
                <FotoDesapego {...(anuncio.foto === null ? {} : { fotos: [anuncio.foto] })} />
              </span>
            }
          >
            <b className="block font-semibold">{anuncio.title}</b>
            <span className="block">
              {[rotuloDoPreco(anuncio.precoCentavos), anuncio.bairro].filter(Boolean).join(", ")}
            </span>
          </Linha>
        ))}
        {negocios.map((negocio) => (
          <LinhaDoNegocio key={negocio.id} negocio={negocio} />
        ))}
      </div>
    </section>
  )
}
