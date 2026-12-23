import type { AssuntoDeAjuda } from "@bivaque/contracts/ajuda"
import { useState } from "react"
import type { ResultadoDoPedidoDeAjuda } from "@/lib/dados/ajuda"
import { Botao, Folha, FolhaCabecalho } from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { useSessao } from "@/src/sessao/useSessao"
import { FormularioDeAjuda } from "./FormularioDeAjuda"

/**
 * Folha "Falar com a gente": de baixo no celular, centrada no computador.
 * Quem tem conta recebe a resposta nos avisos; quem não tem deixa um contato.
 */
export function FolhaFalar({
  aberta,
  onFechar,
  assuntoInicial,
  onEnviado,
}: {
  aberta: boolean
  onFechar: () => void
  assuntoInicial?: AssuntoDeAjuda
  onEnviado?: (resultado: ResultadoDoPedidoDeAjuda) => void
}) {
  const escopo = escopoDaConta()
  const sessao = useSessao()
  const comConta =
    sessao.data !== undefined &&
    (sessao.data.estado === "conta" || sessao.data.estado === "entrada")
  const [enviado, setEnviado] = useState(false)
  const fechar = () => {
    setEnviado(false)
    onFechar()
  }
  const descricao = comConta
    ? "A resposta chega nos seus avisos, aqui no app."
    : "A resposta chega no contato que você deixar."

  return (
    <Folha aberta={aberta} onFechar={fechar}>
      {aberta &&
        (enviado ? (
          <div className="min-h-0 overflow-y-auto pb-6">
            <FolhaCabecalho titulo="Mensagem enviada" descricao={descricao} />
            <div className="px-6">
              <Botao cheio arredondado="bloco" onClick={fechar}>
                Fechar
              </Botao>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <FolhaCabecalho titulo="Falar com a gente" descricao={descricao} />
            <FormularioDeAjuda
              comConta={comConta}
              escopo={escopo}
              {...(assuntoInicial === undefined ? {} : { assuntoInicial })}
              aoEnviado={(resultado) => {
                setEnviado(true)
                onEnviado?.(resultado)
              }}
            />
          </div>
        ))}
    </Folha>
  )
}
