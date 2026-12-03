import { useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { CabecaDePagina } from "@/components/bivaque/cabeca-de-pagina"
import { CartaoDeNegocio } from "@/components/bivaque/cartao-de-anuncio"
import { ChipsDeFiltro } from "@/components/bivaque/chips-de-filtro"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { EstadoVazio } from "@/components/bivaque/estado-vazio"
import { Grade } from "@/components/bivaque/grade"
import { type ListaDeNegocios, lerNegocios } from "@/lib/dados/negocios"
import {
  useCargaDaLista,
  useEntradaDaTela,
  useNavegacao,
  useRolagemEFoco,
} from "@/lib/navegacao/react"
import { tituloDaRota } from "@/lib/navegacao/rotas"
import { type ItemDeSegmento, Segmentos } from "@/src/pecas/segmentos"
import { FalhaDaLeitura } from "./FalhaDaLeitura"

/**
 * A lista de negócios da cidade (F07), com as três seções do Mercado no topo.
 *
 * A página tem nome próprio ("Mercado da cidade") — antes ela e a aba se
 * chamavam "Negócios" — e as seções são segmentos que navegam de verdade. A
 * contagem de cada segmento é a que a lista daquela seção já entrega, com o `+`
 * quando há mais páginas; falha de leitura deixa a seção sem número, nunca com
 * zero inventado.
 */

export function Negocios() {
  const navegacao = useNavegacao()
  const entrada = useEntradaDaTela()
  const categoria = entrada.filtros["categoria-negocio"] ?? ""
  const [dados, setDados] = useState<ListaDeNegocios | null>(null)
  const [erro, setErro] = useState<unknown>(null)
  const [rodada, setRodada] = useState(0)
  const [mais, setMais] = useState(false)
  const [erroMais, setErroMais] = useState(false)
  const [maisIndicados, setMaisIndicados] = useState(false)
  const [erroMaisIndicados, setErroMaisIndicados] = useState(false)
  const [salvos, setSalvos] = useState<ReadonlySet<string>>(() => new Set())
  const controle = useRef<AbortController | null>(null)

  // A lista só devolve a rolagem quando o dado chegou (NAV-001): voltar de um
  // negócio não restaura a posição sobre uma lista ainda vazia.
  const carga = useCargaDaLista(dados !== null || erro !== null)
  useRolagemEFoco(carga)
  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada repete a leitura por pedido da pessoa
  useEffect(() => {
    const leitura = new AbortController()
    controle.current = leitura
    setDados(null)
    setErro(null)
    setMais(false)
    setErroMais(false)
    setMaisIndicados(false)
    setErroMaisIndicados(false)
    void lerNegocios({ categoria, signal: leitura.signal })
      .then((lidos) => {
        if (!leitura.signal.aborted) setDados(lidos)
      })
      .catch((falha: unknown) => {
        if (!leitura.signal.aborted) setErro(falha)
      })
    return () => leitura.abort()
  }, [categoria, rodada])

  async function carregarMais() {
    const leitura = controle.current
    if (dados === null || dados.proximo === null || mais || leitura === null) return
    setMais(true)
    setErroMais(false)
    try {
      const lidos = await lerNegocios({ categoria, depois: dados.proximo, signal: leitura.signal })
      // As indicadas (e o cursor delas) não vêm nas páginas seguintes dos negócios: ficam como estão.
      if (!leitura.signal.aborted)
        setDados({
          ...lidos,
          negocios: [...dados.negocios, ...lidos.negocios],
          indicados: dados.indicados,
          proximoIndicado: dados.proximoIndicado,
        })
    } catch {
      if (!leitura.signal.aborted) setErroMais(true)
    } finally {
      if (!leitura.signal.aborted) setMais(false)
    }
  }

  async function carregarMaisIndicados() {
    const leitura = controle.current
    if (dados === null || dados.proximoIndicado === null || maisIndicados || leitura === null)
      return
    setMaisIndicados(true)
    setErroMaisIndicados(false)
    try {
      const lidos = await lerNegocios({
        categoria,
        indicadosDepois: dados.proximoIndicado,
        signal: leitura.signal,
      })
      if (!leitura.signal.aborted)
        setDados({
          ...dados,
          indicados: [...dados.indicados, ...lidos.indicados],
          proximoIndicado: lidos.proximoIndicado,
        })
    } catch {
      if (!leitura.signal.aborted) setErroMaisIndicados(true)
    } finally {
      if (!leitura.signal.aborted) setMaisIndicados(false)
    }
  }

  // O caminho real de cadastro é o Meu negócio: a ficha é criada na tela que
  // gerencia a página, e o botão leva direto para lá (F07, RUN-177).
  const anunciar = () => void navegacao.irPara("meu-negocio")

  const segmentos: readonly ItemDeSegmento[] = [
    {
      id: "desapegos",
      rotulo: "Desapegos",
      contagem: null,
    },
    {
      id: "imoveis",
      rotulo: "Imóveis",
      contagem: null,
    },
    {
      id: "negocios",
      rotulo: "Negócios",
      contagem: null,
    },
  ]

  return (
    <section data-tela="negocios" className="grid gap-2">
      <CabecaDePagina
        titulo={tituloDaRota("negocios")}
        subtitulo={
          dados === null
            ? "Serviços da sua cidade."
            : `O que a comunidade de ${dados.cidade} está anunciando.`
        }
        acao={
          <Botao tom="texto" onClick={() => void navegacao.irPara("pedidos")}>
            Meus pedidos
          </Botao>
        }
      />
      <Segmentos
        itens={segmentos}
        valor="negocios"
        rotulo="Seções do Mercado"
        grupo="mercado"
        aoEscolher={(secao) => void navegacao.irPara(secao, { replace: true })}
        acao={
          <Botao tom="tonal" icone="add" data-acao="anunciar-negocio" onClick={anunciar}>
            Divulgar meu negócio
          </Botao>
        }
      />
      {erro !== null ? (
        <FalhaDaLeitura falha={erro} aoTentar={() => setRodada((atual) => atual + 1)} />
      ) : dados === null ? (
        <EsqueletoDeLista linhas={4} />
      ) : (
        <>
          <ChipsDeFiltro
            rotulo="Categorias de negócios"
            valor={categoria || "todas"}
            itens={[
              { id: "todas", rotulo: "Todas" },
              ...dados.categorias.map((item) => ({ id: item.id, rotulo: item.nome })),
            ]}
            aoEscolher={(id) =>
              void navegacao.atualizar({
                filtros: { "categoria-negocio": id === "todas" ? "" : id },
              })
            }
          />
          {dados.negocios.length === 0 && dados.indicados.length === 0 ? (
            <EstadoVazio
              titulo="Ainda sem negócios cadastrados"
              texto="Quando um negócio desta categoria estiver disponível na sua cidade, ele aparece aqui."
              icone="storefront"
              acao={{ rotulo: "Divulgar meu negócio", aoAcionar: anunciar }}
            />
          ) : (
            <>
              {dados.negocios.length === 0 ? null : (
                <>
                  <p className="text-sm text-(--on-surface-variant)">
                    {dados.negocios.length} {dados.negocios.length === 1 ? "negócio" : "negócios"}{" "}
                    em {dados.cidade}
                  </p>
                  <Grade formato="cartoes">
                    {dados.negocios.map((negocio) => (
                      <CartaoDeNegocio
                        key={negocio.id}
                        negocio={{
                          id: negocio.id,
                          nome: negocio.nome,
                          categoria: negocio.categoriaNome,
                          cidade: dados.cidade,
                          salvo: salvos.has(negocio.id),
                        }}
                        aoAbrir={() =>
                          void navegacao.irPara("negocio", { parametros: { id: negocio.id } })
                        }
                        aoSalvar={() =>
                          setSalvos((atual) => {
                            const proximos = new Set(atual)
                            if (proximos.has(negocio.id)) proximos.delete(negocio.id)
                            else proximos.add(negocio.id)
                            return proximos
                          })
                        }
                      />
                    ))}
                  </Grade>
                </>
              )}
              {dados.indicados.length === 0 ? null : (
                <section
                  data-secao="indicados"
                  aria-labelledby="titulo-indicados"
                  className="grid gap-2"
                >
                  <h2 id="titulo-indicados" className="text-base font-semibold">
                    Indicados pela vizinhança
                  </h2>
                  <p className="text-sm text-(--on-surface-variant)">
                    Profissionais que um vizinho indicou e que aceitaram aparecer.
                  </p>
                  <Grade formato="cartoes">
                    {dados.indicados.map((negocio) => (
                      <CartaoDeNegocio
                        key={negocio.id}
                        negocio={{
                          id: negocio.id,
                          nome: negocio.nome,
                          categoria: negocio.categoriaNome,
                          cidade: dados.cidade,
                          // Indicada por um vizinho (selo e linha do cartão); sem "salvar": a ficha
                          // indicada não tem lista de salvos.
                          indicacoes: 1,
                        }}
                        aoAbrir={() =>
                          void navegacao.irPara("negocio", { parametros: { id: negocio.id } })
                        }
                      />
                    ))}
                  </Grade>
                  {erroMaisIndicados ? (
                    <p role="alert" className="text-sm text-(--destructive)">
                      Não foi possível carregar mais fichas indicadas. As anteriores continuam aqui.
                    </p>
                  ) : null}
                  {dados.proximoIndicado === null ? null : (
                    <Botao
                      tom="contornado"
                      data-acao="ver-mais-indicados"
                      disabled={maisIndicados}
                      onClick={() => void carregarMaisIndicados()}
                    >
                      {maisIndicados
                        ? "Carregando…"
                        : erroMaisIndicados
                          ? "Tentar de novo"
                          : "Ver mais indicados"}
                    </Botao>
                  )}
                </section>
              )}
            </>
          )}
          {erroMais ? (
            <p role="alert" className="text-sm text-(--destructive)">
              Não foi possível carregar mais negócios. Os anteriores continuam aqui.
            </p>
          ) : null}
          {dados.proximo === null ? null : (
            <Botao tom="contornado" disabled={mais} onClick={() => void carregarMais()}>
              {mais ? "Carregando…" : erroMais ? "Tentar de novo" : "Ver mais negócios"}
            </Botao>
          )}
        </>
      )}
    </section>
  )
}
