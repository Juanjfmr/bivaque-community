"use client"

import { useParams } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { Capa } from "@/components/bivaque/capa"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { Etiqueta } from "@/components/bivaque/etiqueta"
import { Icone } from "@/components/bivaque/icone"
import { Secao } from "@/components/bivaque/secao"
import { buscarNegocio, type Negocio as FichaDoNegocio } from "@/lib/dados/negocios"
import { useNavegacao, useRolagemEFoco } from "@/lib/navegacao/react"
import { CARGA_CONCLUIDA } from "@/lib/navegacao/restauracao"
import { validarParametros } from "@/lib/navegacao/rotas"
import { AssumirOuRemover } from "@/src/negocios/AssumirOuRemover"
import { FalhaDaLeitura } from "@/src/negocios/FalhaDaLeitura"
import { precoEmReais } from "@/src/negocios/formulario"
import { telefoneParaTela } from "@/src/negocios/formularioDeIndicacao"
import { NotasDaVizinhanca } from "@/src/negocios/NotasDaVizinhanca"
import { RetirarMinhaFicha } from "@/src/negocios/RetirarMinhaFicha"
import { TelaIndisponivel } from "@/src/telas/TelaIndisponivel"

export function Negocio() {
  const parametros = useParams({ strict: false }) as Record<string, string | undefined>
  const id = parametros["id"] ?? ""
  const navegacao = useNavegacao()
  const [negocio, setNegocio] = useState<FichaDoNegocio | null>(null)
  const [erro, setErro] = useState<unknown>(null)
  const [rodada, setRodada] = useState(0)
  const [salvo, setSalvo] = useState(false)
  const [assumindo, setAssumindo] = useState(false)

  useRolagemEFoco(CARGA_CONCLUIDA)
  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada é o pedido de tentar de novo
  useEffect(() => {
    const controle = new AbortController()
    setNegocio(null)
    setErro(null)
    setSalvo(false)
    setAssumindo(false)
    void buscarNegocio(id, { signal: controle.signal })
      .then((lido) => {
        if (!controle.signal.aborted) setNegocio(lido)
      })
      .catch((falha: unknown) => {
        if (!controle.signal.aborted) setErro(falha)
      })
    return () => controle.abort()
  }, [id, rodada])

  const validacao = validarParametros("negocio", { id })
  if (!validacao.ok) return <TelaIndisponivel motivo={validacao.motivo} />

  return (
    <section data-tela="negocio" className="grid gap-2">
      {erro !== null ? (
        <FalhaDaLeitura falha={erro} aoTentar={() => setRodada((atual) => atual + 1)} />
      ) : negocio === null ? (
        <EsqueletoDeLista linhas={3} />
      ) : (
        <>
          {negocio.foto === null ? null : (
            <Capa
              fonte={negocio.foto}
              alt={negocio.fotoDescricao ?? negocio.nome}
              className="rounded-2xl"
            />
          )}
          <div className="grid gap-2 px-1">
            <Etiqueta tom="neutro">{negocio.categoriaNome}</Etiqueta>
            <h1
              id="titulo-da-tela"
              data-titulo-da-tela
              tabIndex={-1}
              className="text-[24px] leading-8"
            >
              {negocio.nome}
            </h1>
            <p className="text-sm text-(--on-surface-variant)">
              {negocio.categoriaNome} · {negocio.cidade}
            </p>
          </div>
          <Secao titulo="Como pode ajudar">
            <p className="text-[15px] leading-6">
              {negocio.descricao ??
                (negocio.indicado
                  ? "Indicado por um vizinho e aceito pelo profissional, com conta no Bivaque. Ele ainda não completou a ficha."
                  : "O responsável ainda não completou a descrição.")}
            </p>
          </Secao>
          {negocio.horario === null ? null : (
            <Secao titulo="Horário de atendimento">
              <p
                data-campo="horario"
                className="flex items-start gap-2 text-[15px] leading-6 whitespace-pre-line"
              >
                <Icone nome="schedule" className="mt-0.5 size-5 shrink-0 text-(--primary)" />
                <span className="min-w-0 break-words">{negocio.horario}</span>
              </p>
            </Secao>
          )}
          {negocio.servicos.length === 0 ? null : (
            <Secao titulo="Serviços">
              <ul data-lista="servicos" className="grid gap-2">
                {negocio.servicos.map((item) => (
                  <li
                    key={item.id}
                    data-servico={item.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-2xl bg-(--surface-lowest) px-4 py-3 ring-1 ring-(--outline-variant)"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <b className="break-words text-[15px] font-semibold">{item.titulo}</b>
                      {item.descricao === null ? null : (
                        <small className="break-words text-[13px] text-(--on-surface-variant)">
                          {item.descricao}
                        </small>
                      )}
                    </div>
                    {item.precoCentavos === null ? null : (
                      <span
                        data-preco={item.precoCentavos}
                        className="shrink-0 text-[15px] font-semibold"
                      >
                        {precoEmReais(item.precoCentavos)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {negocio.servicos.some((item) => item.precoCentavos !== null) ? (
                <p className="text-[13px] text-(--on-surface-variant)">
                  Preços de referência. O valor final é combinado entre vocês.
                </p>
              ) : null}
            </Secao>
          )}
          <Secao titulo="Onde atende">
            <ul data-lista="onde-atende" className="flex flex-wrap gap-2">
              <li className="flex min-h-9 items-center gap-1.5 rounded-full bg-(--surface-lowest) px-3 text-sm ring-1 ring-(--outline-variant)">
                <Icone nome="location_on" className="size-4 text-(--primary)" />
                {negocio.cidade}
              </li>
              {negocio.bairros.map((bairro) => (
                <li
                  key={bairro}
                  data-bairro={bairro}
                  className="flex min-h-9 items-center gap-1.5 rounded-full bg-(--surface-lowest) px-3 text-sm ring-1 ring-(--outline-variant)"
                >
                  {bairro}
                </li>
              ))}
            </ul>
          </Secao>
          {negocio.indicado ? (
            <Secao titulo="Contato">
              {negocio.telefone === null ? (
                <p className="text-sm text-(--on-surface-variant)">
                  O contato não está disponível agora.
                </p>
              ) : (
                <a
                  href={`tel:${negocio.telefone}`}
                  data-acao="ligar-indicado"
                  className="inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-(--primary) px-4 text-sm font-semibold text-(--primary-foreground)"
                >
                  Ligar:{" "}
                  <span data-campo="telefone-indicado">{telefoneParaTela(negocio.telefone)}</span>
                </a>
              )}
              <p className="text-sm text-(--on-surface-variant)">
                Este profissional aceitou aparecer para a cidade. Valores e combinados são entre
                vocês.
              </p>
            </Secao>
          ) : (
            <>
              <NotasDaVizinhanca negocioId={negocio.id} podeEscrever={negocio.podePedir} />
              <Secao titulo="Pedir um serviço">
                <p className="text-sm text-(--on-surface-variant)">
                  Descreva o que precisa. Valores e pagamento são combinados entre vocês.
                </p>
                <div className="flex flex-wrap gap-2">
                  {/* A folha do pedido tem endereço próprio (`/app/pedidos/novo`) e o
                    negócio vai no `?destino=`. O link carrega a busca nativa, como o
                    "Vou me mudar para cá" do Você — sem cópia da folha nesta tela. */}
                  <a
                    href={`/app/pedidos/novo?destino=${encodeURIComponent(negocio.id)}`}
                    data-acao="pedir-orcamento"
                    aria-disabled={!negocio.podePedir}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-(--primary) px-4 text-sm font-semibold text-(--primary-foreground) aria-disabled:pointer-events-none aria-disabled:opacity-50"
                  >
                    <Icone nome="request_quote" className="size-5" />
                    Pedir orçamento
                  </a>
                  <Botao
                    tom="contornado"
                    icone={salvo ? "bookmark" : "bookmark_border"}
                    aria-pressed={salvo}
                    onClick={() => setSalvo((atual) => !atual)}
                  >
                    {salvo ? "Salvo nesta visita" : "Salvar negócio"}
                  </Botao>
                  <Botao tom="texto" onClick={() => void navegacao.irPara("pedidos")}>
                    Meus pedidos
                  </Botao>
                </div>
                {negocio.podePedir ? null : (
                  <p className="text-sm text-(--on-surface-variant)">
                    Esta é a sua ficha. Os pedidos de serviço são enviados a outros negócios.
                  </p>
                )}
              </Secao>
            </>
          )}
          {negocio.indicado && negocio.minha ? (
            <Secao titulo="Sua ficha">
              <RetirarMinhaFicha
                negocioId={negocio.id}
                aoRetirar={() => void navegacao.irPara("negocios", { replace: true })}
              />
            </Secao>
          ) : null}
          {negocio.minha ? null : (
            <Secao titulo="É seu negócio?">
              <p className="text-sm text-(--on-surface-variant)">
                Se esta ficha é sua, assuma o cuidado dela. Se ela não deve aparecer, peça a
                remoção.
              </p>
              <div>
                <Botao
                  tom="contornado"
                  icone="storefront"
                  data-acao="assumir-ou-remover"
                  onClick={() => setAssumindo(true)}
                >
                  É seu negócio? Assumir ou remover
                </Botao>
              </div>
            </Secao>
          )}
          {assumindo ? (
            <AssumirOuRemover
              negocioId={negocio.id}
              nome={negocio.nome}
              aoFechar={() => setAssumindo(false)}
            />
          ) : null}
        </>
      )}
    </section>
  )
}
