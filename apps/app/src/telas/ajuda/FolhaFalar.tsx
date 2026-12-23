import type { AssuntoDeAjuda } from "@bivaque/contracts/ajuda"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import type { ResultadoDoPedidoDeAjuda } from "@/lib/dados/ajuda"
import { descricaoDaAjuda } from "@/src/ajuda/descricao"
import { limparResultadoDoEnvioDeAjuda, useSituacaoDoEnvioDeAjuda } from "@/src/ajuda/envio"
import { estadoDaSessaoNaAjuda } from "@/src/ajuda/sessao"
import { Folha, FolhaCabecalho } from "@/src/ds"
import { chaveDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { lerSessao } from "@/src/sessao/sessao"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { FormularioDeAjuda } from "./FormularioDeAjuda"
import { SucessoDaAjuda } from "./SucessoDaAjuda"

/** Lê a sessão que já está no cache, sem nunca disparar uma busca nova. */
export const CONSULTA_DA_SESSAO_SEM_BUSCA = {
  queryKey: CHAVE_DA_SESSAO,
  queryFn: lerSessao,
  enabled: false,
  retry: false,
} as const

/**
 * Folha "Falar com a gente": de baixo no celular, centrada no computador.
 * Lê a sessão que já está no cache (nunca dispara busca); o envio vive fora
 * dela, então fechar ou reabrir não perde o que está em curso.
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
  const chave = chaveDeEnvio(escopo, "ajuda")
  const sessao = useQuery(CONSULTA_DA_SESSAO_SEM_BUSCA).data
  const estado = estadoDaSessaoNaAjuda(sessao)
  const situacao = useSituacaoDoEnvioDeAjuda(chave)
  const [enviado, setEnviado] = useState<ResultadoDoPedidoDeAjuda | null>(null)
  const abertaRef = useRef(aberta)
  abertaRef.current = aberta

  useEffect(() => {
    if (!aberta) setEnviado(null)
  }, [aberta])

  useEffect(() => {
    if (situacao.resultado === null) return
    if (abertaRef.current) setEnviado(situacao.resultado)
    limparResultadoDoEnvioDeAjuda(chave)
  }, [situacao.resultado, chave])

  const resultado = enviado ?? (aberta ? situacao.resultado : null)
  const fechar = () => {
    setEnviado(null)
    onFechar()
  }
  const descricao = descricaoDaAjuda(sessao, estado, situacao.exigeContato, resultado)

  return (
    <Folha aberta={aberta} onFechar={fechar}>
      {aberta &&
        (resultado !== null ? (
          <SucessoDaAjuda descricao={descricao} onFechar={fechar} />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <FolhaCabecalho titulo="Falar com a gente" descricao={descricao} />
            <FormularioDeAjuda
              estado={estado}
              escopo={escopo}
              {...(assuntoInicial === undefined ? {} : { assuntoInicial })}
              aoEnviado={(valor) => {
                onEnviado?.(valor)
              }}
            />
          </div>
        ))}
    </Folha>
  )
}
