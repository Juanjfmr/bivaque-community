import { useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { decidirPedido, lerPedidosDoGrupo, type PedidosDoGrupo } from "@/lib/dados/grupos"
import { Botao as BotaoPeca } from "@/src/pecas/pecas"

export function Pedidos({ id }: { id: string }) {
  const [ocupado, setOcupado] = useState(false)
  const [retorno, setRetorno] = useState("")
  const [dados, setDados] = useState<PedidosDoGrupo | null>(null)
  const [erro, setErro] = useState(false)
  const [erroMais, setErroMais] = useState(false)
  const [rodada, setRodada] = useState(0)
  const [mais, setMais] = useState(false)
  const controle = useRef<AbortController | null>(null)
  const paginaEmCurso = useRef(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada solicita uma nova leitura
  useEffect(() => {
    const pedido = new AbortController()
    controle.current = pedido
    paginaEmCurso.current = false
    setDados(null)
    setErro(false)
    setErroMais(false)
    setMais(false)
    void lerPedidosDoGrupo(id, { signal: pedido.signal })
      .then((lidos) => {
        if (!pedido.signal.aborted) setDados(lidos)
      })
      .catch(() => {
        if (!pedido.signal.aborted) setErro(true)
      })
    return () => pedido.abort()
  }, [id, rodada])

  return (
    <section data-pedidos-entrada="sim" className="grid gap-2">
      <h2 className="min-h-11 text-sm font-semibold">
        Pedidos de entrada{dados ? ` (${dados.pedidos.length})` : ""}
      </h2>
      {retorno ? <p role="status">{retorno}</p> : null}
      {erro ? (
        <div role="alert">
          <p>Não foi possível carregar os pedidos.</p>
          <Botao tom="texto" onClick={() => setRodada((r) => r + 1)}>
            Tentar de novo
          </Botao>
        </div>
      ) : !dados ? (
        <EsqueletoDeLista linhas={2} />
      ) : dados.pedidos.length === 0 ? (
        <p className="text-sm">Nenhum pedido pendente.</p>
      ) : (
        <ul>
          {dados.pedidos.map((p) => (
            <li key={p.id} className="border-b border-(--border) py-3 text-sm">
              <b>{p.nome || "Membro"}</b>
              <p className="min-w-0 break-words">{p.motivo || "Sem motivo informado."}</p>
              <div className="flex flex-wrap gap-2 py-2">
                {(["aprovar", "recusar"] as const).map((decisao) => (
                  <BotaoPeca
                    key={decisao}
                    compacto
                    tom={decisao === "aprovar" ? "contorno" : "texto"}
                    className={
                      decisao === "aprovar" ? "min-h-11! border-(--foreground)!" : "min-h-11!"
                    }
                    disabled={ocupado}
                    onClick={() => {
                      setOcupado(true)
                      setRetorno("")
                      void decidirPedido(id, p.id, decisao)
                        .then(() => {
                          setDados((atual) =>
                            atual
                              ? {
                                  ...atual,
                                  pedidos: atual.pedidos.filter((item) => item.id !== p.id),
                                }
                              : atual,
                          )
                          setRetorno(
                            decisao === "aprovar" ? "Pedido aprovado." : "Pedido recusado.",
                          )
                        })
                        .catch(() =>
                          setRetorno("Não foi possível atualizar o pedido. Tente de novo."),
                        )
                        .finally(() => setOcupado(false))
                    }}
                  >
                    {decisao === "aprovar" ? "Aprovar" : "Recusar"}
                  </BotaoPeca>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {dados?.proximo ? (
        <div className="grid justify-items-start gap-2">
          {erroMais ? <p role="alert">Não foi possível carregar mais pedidos.</p> : null}
          <Botao
            tom="texto"
            disabled={mais}
            onClick={() => {
              const pedido = controle.current
              if (!pedido || pedido.signal.aborted || paginaEmCurso.current || !dados?.proximo)
                return
              paginaEmCurso.current = true
              const cursor = dados.proximo
              setMais(true)
              setErroMais(false)
              void lerPedidosDoGrupo(id, { depois: cursor, signal: pedido.signal })
                .then((pagina) => {
                  if (!pedido.signal.aborted)
                    setDados((atual) =>
                      atual?.proximo === cursor
                        ? { ...pagina, pedidos: [...atual.pedidos, ...pagina.pedidos] }
                        : atual,
                    )
                })
                .catch(() => {
                  if (!pedido.signal.aborted) setErroMais(true)
                })
                .finally(() => {
                  if (!pedido.signal.aborted) {
                    paginaEmCurso.current = false
                    setMais(false)
                  }
                })
            }}
          >
            {mais ? "Carregando…" : "Ver mais pedidos"}
          </Botao>
        </div>
      ) : null}
    </section>
  )
}
