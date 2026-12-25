import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import {
  Botao,
  CampoBusca,
  CartaoMural,
  Chip,
  classeDaLista,
  contar,
  Esqueleto,
  Estado,
  LinhaNegocio,
  Lista,
  type Negocio,
  TEXTOS,
  useDisposicao,
  useRolagemGuardada,
  useTeclado,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { iconeDaCategoria } from "@/src/inicio/categorias"
import { lerTopoDaLista } from "@/src/navegacao/rolagem-coluna"
import { consumirFocoNaLinhaPorSeta, limparLinhaPorSeta } from "@/src/navegacao/teclado"
import { segmento } from "@/src/negocios/busca"
import { juntarNegocios, useNegocios } from "@/src/negocios/consulta"
import { estadoDaFalha } from "@/src/negocios/falha"
import {
  buscaDoRoteador,
  categoriaDaConsulta,
  FILTROS_DE_NEGOCIOS_VAZIOS,
  type FiltrosDeNegocios,
  filtrarNegocios,
  grupoDe,
  lerFiltrosDaLocalizacao,
  recorteLocal,
  temFiltroAtivo,
} from "@/src/negocios/filtros"
import {
  destinoDaSugestao,
  destinoDosFiltrosDaLista,
  estadoComOrigemDaSugestao,
} from "@/src/negocios/navegacao"
import {
  chaveDaMemoriaDaLista,
  consumirLinhaDeOrigem,
  consumirRolagemDaLista,
  deveRestaurarRolagem,
  elementoNaTela,
  estadoComLinhaAcionada,
  estadoComOrigemDaLista,
  guardarOrigemDaLista,
} from "@/src/negocios/origem"
import { aindaVaiCarregarLista, deveBuscarProximaPagina } from "@/src/negocios/paginacao"
import { useAlternarSalvo } from "@/src/negocios/useSalvar"
import { escopoDaConta } from "@/src/sessao/cache"
import { iniciaisDoNome } from "@/src/voce/formato"
import { FalhaDeLeitura, SemConexao } from "./FalhaDeLeitura"

function comoNegocio(negocio: ResumoDoNegocio): Negocio {
  return {
    nome: negocio.nome,
    tipo: segmento(negocio),
    icone: iconeDaCategoria(negocio.categoria),
  }
}

function elementoRolavel(inicio: HTMLElement | null): HTMLElement | null {
  if (typeof window === "undefined" || inicio === null) return null
  let atual = inicio.parentElement
  while (atual !== null) {
    const estilo = window.getComputedStyle(atual)
    if (/(auto|scroll)/.test(estilo.overflowY) && atual.scrollHeight > atual.clientHeight) {
      return atual
    }
    atual = atual.parentElement
  }
  return null
}

/**
 * A lista de negócios da cidade. No computador também aparece ao lado da
 * ficha (`aoLado`); os filtros moram na URL, então trocar de ficha ou voltar
 * mantém o mesmo recorte.
 */
export function ListaDeNegocios({
  aoLado = false,
  aoFechar,
}: {
  aoLado?: boolean
  /** no computador, Esc fecha a página aberta ao lado */
  aoFechar?: (() => void) | undefined
}) {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const escopo = escopoDaConta()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const filtros = lerFiltrosDaLocalizacao(localizacao)
  const consulta = useNegocios(categoriaDaConsulta(filtros))
  const alternarSalvo = useAlternarSalvo()
  const [texto, setTexto] = useState(filtros.q)
  const raiz = useRef<HTMLElement>(null)
  const rolagemAplicada = useRef(false)
  const memoriaDaChave = useRef<string | null>(null)
  const [linhaParaFocar, setLinhaParaFocar] = useState<string | null>(null)
  const chaveMemoria = chaveDaMemoriaDaLista(escopo, filtros)
  const rolagem = useRolagemGuardada(`negocios:${chaveMemoria}`, localizacao.pathname)
  const prefixoDoNegocio = "/negocio/"
  const idDaRota =
    aoLado && localizacao.pathname.startsWith(prefixoDoNegocio)
      ? decodeURIComponent(localizacao.pathname.slice(prefixoDoNegocio.length))
      : ""

  const semPermissao = consulta.isError && estadoDaFalha(consulta.error) === "sem-permissao"
  const erroDeAcesso = semPermissao ? consulta.error : null
  const juntada =
    erroDeAcesso !== null || consulta.data === undefined
      ? null
      : juntarNegocios(consulta.data.pages)

  useEffect(() => {
    if (filtros.q !== texto.trim()) setTexto(filtros.q)
  }, [filtros.q, texto])

  const recorteEhLocal = recorteLocal(filtros)
  const podeBuscarProxima = deveBuscarProximaPagina({
    filtros,
    temDados: juntada !== null,
    temMais: consulta.hasNextPage,
    buscandoProxima: consulta.isFetchingNextPage,
    buscando: consulta.isFetching,
    erroProxima: consulta.isFetchNextPageError,
    pausada: consulta.fetchStatus === "paused",
    semPermissao: erroDeAcesso !== null,
  })

  // Sem ref de página pedida: o efeito depende de `isFetching`, então acabou
  // uma busca (inclusive cancelada por salvar/indicar) ele pede a próxima.
  useEffect(() => {
    if (!podeBuscarProxima || consulta.isFetching) return
    void consulta.fetchNextPage().catch(() => {})
  }, [podeBuscarProxima, consulta.isFetching, consulta.fetchNextPage])

  // biome-ignore lint/correctness/useExhaustiveDependencies: a memória lê o recorte e os dados carregados
  useEffect(() => {
    if (juntada === null) return
    const caixa = raiz.current
    if (caixa === null) return
    const visivel = elementoNaTela(caixa)
    if (!rolagemAplicada.current) {
      rolagemAplicada.current = true
      if (deveRestaurarRolagem({ temDados: true, jaAplicada: false, visivel })) {
        const rolavel = elementoRolavel(caixa)
        const topo = consumirRolagemDaLista(escopo, filtros)
        if (rolavel !== null && topo > 0) rolavel.scrollTop = topo
      }
    }
    if (aoLado || memoriaDaChave.current === chaveMemoria) return
    memoriaDaChave.current = chaveMemoria
    const linha = consumirLinhaDeOrigem(escopo, filtros)
    if (linha !== null) setLinhaParaFocar(linha)
  }, [juntada, chaveMemoria, aoLado])

  // biome-ignore lint/correctness/useExhaustiveDependencies: repete quando os itens visíveis chegam ou a busca termina
  useEffect(() => {
    if (linhaParaFocar === null) return
    const botao = raiz.current?.querySelector<HTMLButtonElement>(
      `[data-negocio="${linhaParaFocar}"] button`,
    )
    if (botao !== null && botao !== undefined) {
      botao.focus({ preventScroll: true })
      setLinhaParaFocar(null)
      return
    }
    // A linha só pode aparecer numa página futura; se a lista já terminou, descarta.
    if (
      aindaVaiCarregarLista({
        filtros,
        temMais: consulta.hasNextPage,
        buscando: consulta.isFetching,
        erroProxima: consulta.isFetchNextPageError,
        pausada: consulta.fetchStatus === "paused",
      })
    )
      return
    setLinhaParaFocar(null)
  }, [
    linhaParaFocar,
    juntada,
    chaveMemoria,
    consulta.isFetching,
    consulta.hasNextPage,
    consulta.isFetchNextPageError,
    consulta.fetchStatus,
  ])

  const irPara = (novos: FiltrosDeNegocios) => {
    const destino = destinoDosFiltrosDaLista({
      pathname: localizacao.pathname,
      filtros: novos,
      aoLado,
    })
    if (!aoLado) {
      void navegar(destino)
      return
    }
    void navegar({
      ...destino,
      state: (anterior: unknown) =>
        ({
          ...(typeof anterior === "object" && anterior !== null
            ? (anterior as Record<string, unknown>)
            : {}),
          origemAtualizada: true,
        }) as Record<string, unknown>,
    })
  }
  const limpar = () => {
    setTexto("")
    irPara(FILTROS_DE_NEGOCIOS_VAZIOS)
  }
  const mudarTexto = (valor: string) => {
    setTexto(valor)
    irPara({ ...filtros, q: valor })
  }

  const abrir = (id: string, pelaSeta = false) => {
    const destino = rotaPorNome("negocio")?.caminho
    if (destino === undefined) return
    if (!pelaSeta) limparLinhaPorSeta()
    const topo = lerTopoDaLista(emColuna, rolagem.ref.current, elementoRolavel(raiz.current))
    guardarOrigemDaLista(escopo, filtros, id, topo)
    void navegar({
      to: destino,
      params: { id },
      search: buscaDoRoteador(filtros),
      ...(aoLado ? { replace: true } : {}),
      state: (anterior: unknown) =>
        aoLado ? estadoComLinhaAcionada(anterior, id) : estadoComOrigemDaLista(anterior, id),
    })
  }

  const abrirSugestao = () => {
    const destino = destinoDaSugestao()
    if (destino === null) return
    void navegar({
      to: destino,
      search: buscaDoRoteador(filtros),
      state: (anterior: unknown) => estadoComOrigemDaSugestao(anterior),
    })
  }

  const pausada = juntada === null && !consulta.isError && consulta.fetchStatus === "paused"
  const carregando = !pausada && !semPermissao && consulta.isPending && juntada === null
  const erroGeral =
    erroDeAcesso ?? (consulta.isError && juntada === null && !pausada ? consulta.error : null)
  const erroDePagina = consulta.isFetchNextPageError && !semPermissao
  const semConexaoNaBusca =
    juntada !== null && recorteEhLocal && consulta.hasNextPage && consulta.fetchStatus === "paused"
  const resultadoParcial = juntada !== null && (erroDePagina || semConexaoNaBusca)
  const procurando =
    juntada !== null && recorteEhLocal && !semPermissao && consulta.hasNextPage && !resultadoParcial
  const grupo = grupoDe(filtros.grupo)
  const categorias = juntada?.categorias ?? []
  const visiveis = juntada === null ? [] : filtrarNegocios(juntada.negocios, filtros)
  const idsDaLista = visiveis.map((negocio) => negocio.id)
  useTeclado(
    idsDaLista,
    idDaRota,
    abrir,
    aoLado && idDaRota !== "" ? aoFechar : undefined,
    emColuna,
  )

  useEffect(() => {
    if (idDaRota === "" || juntada === null || visiveis.length === 0) return
    const linha = raiz.current?.querySelector<HTMLButtonElement>(
      `[data-linha="${CSS.escape(idDaRota)}"] button`,
    )
    if (linha === null || linha === undefined) return
    if (!consumirFocoNaLinhaPorSeta(idDaRota)) return
    linha.scrollIntoView({ block: "nearest" })
    linha.focus({ preventScroll: true })
  }, [idDaRota, juntada, visiveis.length])

  const temFiltro = temFiltroAtivo(filtros)
  const temMais = consulta.hasNextPage || erroDePagina
  const mostrarContagem = juntada !== null && !procurando && (visiveis.length > 0 || !temMais)
  const mostrarVazio =
    juntada !== null &&
    visiveis.length === 0 &&
    !procurando &&
    !resultadoParcial &&
    !consulta.hasNextPage
  /* cidade ainda sem negócio nenhum: não há o que buscar nem filtrar */
  const cidadeSemNegocio = mostrarVazio && !temFiltro
  /* o mural abre a lista inteira; com recorte, a lista responde direto */
  const mural =
    !aoLado && !emColuna && !temFiltro && visiveis.length >= 4 ? visiveis.slice(0, 6) : []
  const rotuloDaContagem = temMais
    ? `Mostrando ${contar(visiveis.length, "negócio", "negócios")}`
    : contar(visiveis.length, "negócio", "negócios")

  return (
    <section
      ref={raiz}
      aria-label="Negócios"
      data-lista=""
      className={cn(
        "min-w-0",
        emColuna && cn("flex h-full min-h-0 flex-none flex-col", classeDaLista(disposicao)),
      )}
    >
      <div className={cn("px-4", emColuna && "flex-none px-0")}>
        {aoLado ? (
          <h2 className="disp text-titulo-2">Negócios</h2>
        ) : (
          <h1 className="disp text-titulo-1">Negócios</h1>
        )}
        {juntada !== null && juntada.cidade !== "" && (
          <p className="mt-1 text-corpo text-muted-foreground">{juntada.cidade}</p>
        )}
        {!cidadeSemNegocio && (
          <CampoBusca
            id="negocios-busca"
            valor={texto}
            onChange={mudarTexto}
            onLimpar={() => mudarTexto("")}
            rotulo="Buscar negócio ou serviço"
            placeholder="Buscar negócio ou serviço"
            className="mt-3"
          />
        )}
      </div>

      <div
        hidden={cidadeSemNegocio}
        className={cn(
          "sem-barra flex gap-2 overflow-x-auto px-4 py-3",
          cidadeSemNegocio && "hidden",
          emColuna && "flex-none px-0 py-2",
        )}
        role="toolbar"
        aria-label="Filtros"
      >
        <Chip
          on={filtros.salvo}
          icone="bookmark"
          onClick={() => irPara({ ...filtros, salvo: !filtros.salvo })}
        >
          Salvos
        </Chip>
        <Chip
          on={filtros.categoria === null && filtros.grupo === null}
          onClick={() => irPara({ ...filtros, categoria: null, grupo: null })}
        >
          Todos
        </Chip>
        {grupo !== null && (
          <Chip on icone={grupo.icone} onClick={() => irPara({ ...filtros, grupo: null })}>
            {grupo.rotulo}
          </Chip>
        )}
        {categorias.map((categoria) => (
          <Chip
            key={categoria.id}
            on={filtros.categoria === categoria.id}
            onClick={() =>
              irPara({
                ...filtros,
                categoria: filtros.categoria === categoria.id ? null : categoria.id,
                grupo: null,
              })
            }
          >
            {categoria.nome}
          </Chip>
        ))}
      </div>

      <div
        ref={rolagem.ref}
        data-rolagem-lista=""
        onScroll={rolagem.onScroll}
        className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
      >
        {carregando && (
          <div className={cn("px-4", emColuna && "px-0")}>
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
          </div>
        )}

        {pausada && (
          <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
        )}

        {erroGeral !== null && (
          <FalhaDeLeitura
            erro={erroGeral}
            tentar={() => void consulta.refetch()}
            acao="lista"
            tituloSemPermissao="Não foi possível abrir os negócios"
            className="mx-auto max-w-2xl"
          />
        )}

        {juntada !== null && procurando && (
          <div className={cn("px-4 pt-2", emColuna && "px-0")}>
            <p role="status" className="text-corpo-p text-muted-foreground">
              Procurando em mais negócios
            </p>
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
          </div>
        )}

        {juntada !== null && !procurando && (
          <>
            {mural.length > 0 && (
              <section aria-label="Conheça quem atende" className="px-4 pt-4 pb-2">
                <h2 className="disp text-titulo-1 leading-9 text-balance">
                  Conheça antes de chamar
                </h2>
                <div className="grid grid-cols-2 gap-2 pt-4">
                  {mural.map((negocio) => (
                    <CartaoMural
                      key={negocio.id}
                      iniciais={iniciaisDoNome(negocio.nome.replace(/ (d[aeo]s?|e) /gi, " "))}
                      nome={negocio.nome}
                      tipo={segmento(negocio)}
                      onClick={() => abrir(negocio.id)}
                    />
                  ))}
                </div>
              </section>
            )}

            {(mostrarContagem || temFiltro) && !cidadeSemNegocio && (
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 px-4 pt-2",
                  emColuna && "px-0",
                )}
              >
                {mostrarContagem && (
                  <p className="num text-corpo-p text-muted-foreground" aria-live="polite">
                    {rotuloDaContagem}
                  </p>
                )}
                {temFiltro && (
                  <Botao variante="texto" tamanho="p" onClick={limpar}>
                    {TEXTOS.acoes.limpar}
                  </Botao>
                )}
              </div>
            )}

            {visiveis.length > 0 && (
              <Lista variante="linhas" className={emColuna ? "mx-0 mt-2" : "mt-2"}>
                {visiveis.map((negocio) => (
                  <div key={negocio.id} data-negocio={negocio.id} data-linha={negocio.id}>
                    <LinhaNegocio
                      negocio={comoNegocio(negocio)}
                      salvo={negocio.salvo === true}
                      atual={aoLado && idDaRota === negocio.id}
                      {...(negocio.indicacoes > 0
                        ? {
                            indicacoes: {
                              rotulo: contar(
                                negocio.indicacoes,
                                "família indica",
                                "famílias indicam",
                              ),
                            },
                          }
                        : {})}
                      aoAbrir={() => abrir(negocio.id)}
                      aoAlternarSalvo={() => alternarSalvo(negocio.id, negocio.salvo === true)}
                    />
                  </div>
                ))}
              </Lista>
            )}

            {mostrarVazio && (
              <Estado
                tipo="vazio"
                ilustracao={temFiltro ? "busca" : "casa"}
                titulo={temFiltro ? TEXTOS.estados.semNegocio : "Nenhum negócio ainda"}
                descricao={
                  temFiltro
                    ? "Tire um filtro para ver mais opções."
                    : "Conhece alguém que trabalha bem? Sua indicação abre a lista da cidade."
                }
                {...(temFiltro
                  ? { acao: TEXTOS.acoes.limpar, onAcao: limpar }
                  : { acao: "Indicar um negócio", onAcao: abrirSugestao })}
                className="mx-auto max-w-2xl"
              />
            )}

            {resultadoParcial && (
              <div role="alert" className={cn("px-4 pt-4", emColuna && "px-0")}>
                <p className="text-corpo-p text-fechado">
                  {recorteEhLocal
                    ? "Resultado parcial: não foi possível procurar em mais negócios."
                    : "Não foi possível carregar mais."}
                </p>
              </div>
            )}

            {consulta.hasNextPage && !recorteEhLocal && !erroDePagina && (
              <div className={cn("min-w-0 px-4 pt-4", emColuna && "px-0")}>
                <Botao
                  variante="texto"
                  cheio
                  carregando={consulta.isFetchingNextPage}
                  textoCarregando="Carregando"
                  onClick={() => void consulta.fetchNextPage()}
                >
                  Ver mais
                </Botao>
              </div>
            )}

            {(erroDePagina || semConexaoNaBusca) && (
              <div className={cn("min-w-0 px-4 pt-2", emColuna && "px-0")}>
                <Botao
                  variante="texto"
                  cheio
                  carregando={consulta.isFetchingNextPage}
                  textoCarregando="Carregando"
                  onClick={() => void consulta.fetchNextPage()}
                >
                  {TEXTOS.acoes.tentarDeNovo}
                </Botao>
              </div>
            )}
            {!cidadeSemNegocio && juntada.negocios.length > 0 && (
              <div className={cn("px-4 pt-4", emColuna && "px-0")}>
                <Botao variante="tonal" icone="add_business" onClick={abrirSugestao}>
                  Sugerir um negócio
                </Botao>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
