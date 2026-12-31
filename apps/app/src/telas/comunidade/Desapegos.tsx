import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { AnuncioDaLista } from "@/lib/dados/mercado"
import { haQuanto } from "@/lib/ha-quanto"
import {
  anuncioPertoDeCasa,
  idsNaOrdemDaGrade,
  rotuloDaSituacao,
  rotuloDoPreco,
} from "@/src/desapegos/anuncio"
import {
  CATEGORIAS_DOS_DESAPEGOS,
  type CategoriaDeDesapego,
  ORDENS_DOS_DESAPEGOS,
  type OrdemDosDesapegos,
  rotuloDaCondicao,
} from "@/src/desapegos/catalogo"
import { juntarDesapegos, useDesapegos, useMeusVencidos } from "@/src/desapegos/consulta"
import {
  avisaComDados,
  escondeDadosPorPermissao,
  estadoDaFalha,
  mensagemDaFalha,
  pausadaSemDado,
} from "@/src/desapegos/estado"
import {
  contarFiltrosAtivos,
  FILTROS_DOS_DESAPEGOS_VAZIOS,
  type FiltrosDosDesapegos,
  lerFiltrosDosDesapegos,
  lerFiltrosDosDesapegosDaOrigem,
  limparFiltrosDosDesapegos,
  urlDosDesapegos,
} from "@/src/desapegos/filtros-url"
import {
  abrirAnunciar,
  abrirAnuncio,
  irParaFiltrosDosDesapegos,
  origemInterna,
} from "@/src/desapegos/navegacao"
import {
  chaveDaMemoriaDaLista,
  consumirLinhaDeOrigem,
  guardarLinhaDeOrigem,
  seletorDaLinha,
} from "@/src/desapegos/origem"
import { useAlternarSalvoDoAnuncio } from "@/src/desapegos/useSalvar"
import {
  Botao,
  BotaoCoracao,
  CampoBusca,
  CartaoDesapego,
  classeDaLista,
  contar,
  Escolha,
  Esqueleto,
  Estado,
  FotoDesapego,
  LinhaAjuste,
  Lista,
  TEXTOS,
  useDisposicao,
  useRolagemGuardada,
  useTeclado,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { consumirFocoNaLinhaPorSeta, limparLinhaPorSeta } from "@/src/navegacao/teclado"
import { escopoDaConta } from "@/src/sessao/cache"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { useBairroDaConta } from "@/src/voce/consulta"
import { AvisoDeFalha, SemConexao } from "./Estados"
import { FolhaDeFiltros } from "./FolhaDeFiltros"
import { JaVendeu } from "./JaVendeu"

export const desapegosDisponiveis = true

function descricaoCurta(anuncio: AnuncioDaLista): string {
  return [
    anuncio.bairro ?? "Sem bairro informado",
    rotuloDaCondicao(anuncio.condicao) ?? "Condição não informada",
    rotuloDaSituacao(anuncio) ?? "",
  ]
    .filter((parte) => parte !== "")
    .join(" · ")
}

function LinhaDeDesapego({
  anuncio,
  aoAbrir,
  atual = false,
}: {
  anuncio: AnuncioDaLista
  aoAbrir: () => void
  atual?: boolean
}) {
  const fotos = anuncio.foto === null ? [] : [anuncio.foto]
  return (
    <div data-anuncio={anuncio.id} data-linha={anuncio.id} className="min-w-0">
      <LinhaAjuste
        icone="sell"
        titulo={`${rotuloDoPreco(anuncio.precoCents)} · ${anuncio.titulo}`}
        desc={descricaoCurta(anuncio)}
        atual={atual}
        onClick={aoAbrir}
        direita={
          <span className="block size-16 flex-none overflow-hidden rounded-medio bg-muted">
            <FotoDesapego fotos={fotos} titulo={anuncio.titulo} />
          </span>
        }
        className="min-w-0 flex-1"
      />
    </div>
  )
}

function FalhaDaLista({ erro, tentar }: { erro: unknown; tentar: () => void }) {
  const navegar = useNavigate()
  const localizacao = useLocation()
  const estado = estadoDaFalha(erro)
  if (estado === "sem-permissao") {
    const semSessao = erro instanceof FalhaDaApi && erro.codigo === "sem-sessao"
    return (
      <Estado
        tipo="sem-permissao"
        titulo="Não foi possível abrir os desapegos"
        descricao={mensagemDaFalha(erro, "lista")}
        acao={semSessao ? TEXTOS.acoes.entrar : "Ver negócios"}
        onAcao={() =>
          void navegar({
            href: semSessao
              ? caminhoDeEntrada(localizacao.pathname, localizacao.searchStr)
              : "/negocios",
          })
        }
        className="mx-auto max-w-2xl"
      />
    )
  }
  if (estado === "sem-conexao") {
    return <SemConexao tentar={tentar} className="mx-auto max-w-2xl" />
  }
  return (
    <Estado
      tipo="erro"
      titulo="Não foi possível carregar os desapegos"
      descricao={mensagemDaFalha(erro, "lista")}
      acao={TEXTOS.acoes.tentarDeNovo}
      onAcao={tentar}
      className="mx-auto max-w-2xl"
    />
  )
}

/**
 * Aba Desapegos da Comunidade. Sozinha (`aoLado` falso) os filtros moram na
 * URL da Comunidade; no computador, ao lado do detalhe, moram em `state.origem`
 * para a lista continuar enquanto a pessoa abre outro anúncio.
 */
export function Desapegos({
  aoLado = false,
  aoFechar,
}: {
  aoLado?: boolean
  aoFechar?: (() => void) | undefined
}) {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const escopo = escopoDaConta()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const fixa = emColuna && aoLado
  const mostrarGrade = emColuna && !aoLado
  const prefixoDoAnuncio = "/anuncio/"
  const idDaRota =
    aoLado && localizacao.pathname.startsWith(prefixoDoAnuncio)
      ? decodeURIComponent(localizacao.pathname.slice(prefixoDoAnuncio.length))
      : ""
  const origemLateral = (localizacao.state as { origem?: unknown }).origem
  const filtros = aoLado
    ? lerFiltrosDosDesapegosDaOrigem(origemLateral)
    : lerFiltrosDosDesapegos(localizacao.searchStr)
  const [texto, setTexto] = useState(filtros.q)
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const raiz = useRef<HTMLElement>(null)
  const [linhaParaFocar, setLinhaParaFocar] = useState<string | null>(null)

  useEffect(() => {
    if (filtros.q !== texto.trim()) setTexto(filtros.q)
  }, [filtros.q, texto])

  const consulta = useDesapegos(filtros)
  const alternarSalvo = useAlternarSalvoDoAnuncio()
  const bairroDaConta = useBairroDaConta()
  const semPermissao = escondeDadosPorPermissao(consulta)
  const juntada =
    semPermissao || consulta.data === undefined ? null : juntarDesapegos(consulta.data.pages)
  const pausada = juntada === null && !semPermissao && pausadaSemDado(consulta)
  const erroGeral =
    juntada === null && !semPermissao && !pausada && consulta.isError ? consulta.error : null
  const erroDeAcesso = semPermissao ? consulta.error : null
  const erroDeReleitura =
    juntada !== null && !semPermissao && avisaComDados(consulta) ? consulta.error : null
  const carregando = juntada === null && !pausada && !semPermissao && consulta.isPending
  const erroDePagina = consulta.isFetchNextPageError && !semPermissao
  const linhasProntas = juntada !== null && juntada.anuncios.length > 0

  const chaveMemoria = chaveDaMemoriaDaLista(escopo, filtros)
  const rolagem = useRolagemGuardada(
    `${aoLado ? "desapegos-lista" : "desapegos-grade"}:${chaveMemoria}`,
    localizacao.pathname,
  )
  const origem = aoLado && origemInterna(origemLateral) ? origemLateral : urlDosDesapegos(filtros)
  const origemLateralAtualizada =
    aoLado && (localizacao.state as { origemAtualizada?: unknown }).origemAtualizada === true

  useEffect(() => {
    if (!linhasProntas || aoLado || localizacao.pathname !== "/comunidade") return
    const linha = consumirLinhaDeOrigem(chaveMemoria)
    if (linha !== null) setLinhaParaFocar(linha)
  }, [linhasProntas, aoLado, chaveMemoria, localizacao.pathname])

  // biome-ignore lint/correctness/useExhaustiveDependencies: repete quando os itens visíveis chegam
  useEffect(() => {
    if (linhaParaFocar === null) return
    const botao = raiz.current?.querySelector<HTMLButtonElement>(seletorDaLinha(linhaParaFocar))
    if (botao === null || botao === undefined) return
    botao.focus({ preventScroll: true })
    setLinhaParaFocar(null)
  }, [linhaParaFocar, linhasProntas, consulta.isFetching])

  useEffect(() => {
    if (idDaRota === "" || !linhasProntas) return
    const linha = raiz.current?.querySelector<HTMLButtonElement>(seletorDaLinha(idDaRota))
    if (linha === null || linha === undefined) return
    if (!consumirFocoNaLinhaPorSeta(idDaRota)) return
    linha.scrollIntoView({ block: "nearest" })
    linha.focus({ preventScroll: true })
  }, [idDaRota, linhasProntas])

  const irPara = (novos: FiltrosDosDesapegos) => {
    void irParaFiltrosDosDesapegos({
      navegar,
      aoLado,
      caminho: localizacao.pathname,
      novos,
    })
  }
  const mudarTexto = (valor: string) => {
    setTexto(valor)
    irPara({ ...filtros, q: valor })
  }
  const limparBusca = () => {
    setTexto("")
    irPara({ ...filtros, q: "" })
  }
  const limparFiltros = () => {
    irPara(limparFiltrosDosDesapegos(filtros))
  }
  const limparTudo = () => {
    setTexto("")
    irPara(FILTROS_DOS_DESAPEGOS_VAZIOS)
  }
  const abrir = (id: string, pelaSeta = false) => {
    if (!pelaSeta) limparLinhaPorSeta()
    guardarLinhaDeOrigem(chaveMemoria, id)
    void abrirAnuncio({
      navegar,
      id,
      origem,
      substituir: aoLado,
      atualizada: origemLateralAtualizada,
    })
  }
  const anunciar = () => {
    void abrirAnunciar({ navegar, origem })
  }
  const ativos = contarFiltrosAtivos(filtros)
  const procurando = filtros.q.trim() !== ""
  const temRecorte = ativos > 0 || procurando
  // Um por vez: respondido o primeiro, a leitura nova traz o próximo.
  const vencidos = useMeusVencidos(!aoLado && !semPermissao)
  const vencido = procurando ? undefined : vencidos.data?.anuncios[0]
  const jaVendeu = vencido !== undefined && (
    <JaVendeu key={vencido.id} anuncio={vencido} comTitulo className="mx-4 my-3 max-w-2xl" />
  )
  const pertoDeCasa =
    !aoLado && juntada !== null
      ? anuncioPertoDeCasa(juntada.anuncios, bairroDaConta.data?.bairro ?? null, filtros)
      : null
  const idsDaLista = juntada === null ? [] : idsNaOrdemDaGrade(juntada.anuncios, pertoDeCasa)
  useTeclado(idsDaLista, idDaRota, abrir, aoLado && idDaRota !== "" ? aoFechar : undefined, fixa)
  const rotuloLimpar =
    procurando && ativos > 0
      ? "Limpar filtros e busca"
      : procurando
        ? TEXTOS.acoes.limparBusca
        : "Limpar filtros"

  return (
    <section
      ref={raiz}
      aria-label="Desapegos"
      data-lista=""
      className={cn(
        "min-w-0",
        emColuna && "flex h-full min-h-0 flex-1 flex-col",
        fixa && cn("flex-none", classeDaLista(disposicao)),
      )}
    >
      {aoLado && (
        <div className="flex flex-none items-center justify-between gap-2 px-4 pb-2">
          <h2 className="disp text-titulo-2">Desapegos</h2>
        </div>
      )}
      {/* no celular a busca abre no topo da Comunidade */}
      {emColuna && (
        <div className={cn("flex-none px-4", mostrarGrade && "max-w-md")}>
          <CampoBusca
            id="desapegos-busca"
            valor={texto}
            onChange={mudarTexto}
            onLimpar={limparBusca}
            rotulo="Buscar desapego"
            placeholder="Buscar desapego"
          />
        </div>
      )}
      {/* no computador ele rola com a grade: a barra de cima é fixa */}
      {!emColuna && jaVendeu}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-1 px-2 pt-1",
          emColuna && "flex-none",
        )}
      >
        <Escolha
          rotulo="Categoria"
          icone="sell"
          valor={filtros.categoria ?? "todos"}
          ops={[
            ["todos", "Tudo"],
            ...CATEGORIAS_DOS_DESAPEGOS.map((item) => [item.valor, item.rotulo] as const),
          ]}
          onChange={(valor) =>
            irPara({
              ...filtros,
              categoria: valor === "todos" ? null : (valor as CategoriaDeDesapego),
            })
          }
        />
        <Escolha
          rotulo="Ordem"
          icone="swap_vert"
          valor={filtros.ordem}
          ops={ORDENS_DOS_DESAPEGOS.map((item) => [item.valor, item.rotulo] as const)}
          onChange={(valor) => irPara({ ...filtros, ordem: valor as OrdemDosDesapegos })}
        />
        <Botao
          variante="texto"
          tamanho="p"
          icone="tune"
          aria-haspopup="dialog"
          {...(ativos === 0
            ? {}
            : { "aria-label": `Filtrar: ${contar(ativos, "filtro ligado", "filtros ligados")}` })}
          className={cn(ativos > 0 && "bg-secondary")}
          onClick={() => setFiltrosAbertos(true)}
        >
          Filtrar
        </Botao>
        {ativos > 0 && (
          <Botao variante="texto" tamanho="p" onClick={limparFiltros}>
            Limpar filtros
          </Botao>
        )}
      </div>

      <div
        ref={rolagem.ref}
        data-rolagem-lista=""
        onScroll={rolagem.onScroll}
        className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
      >
        {pausada && (
          <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
        )}
        {erroDeAcesso !== null && (
          <FalhaDaLista erro={erroDeAcesso} tentar={() => void consulta.refetch()} />
        )}
        {erroGeral !== null && (
          <FalhaDaLista erro={erroGeral} tentar={() => void consulta.refetch()} />
        )}
        {carregando && (
          <div className="px-4 pt-2">
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
          </div>
        )}
        {erroDeReleitura !== null && (
          <AvisoDeFalha
            texto={mensagemDaFalha(erroDeReleitura, "lista")}
            tentar={() => void consulta.refetch()}
            className="px-4 pt-3"
          />
        )}

        {juntada !== null && (
          <>
            {emColuna && jaVendeu}
            {emColuna && juntada.cidade !== null && juntada.cidade !== "" && (
              <p className="px-4 pt-1 text-corpo-p text-muted-foreground">
                Desapegos de {juntada.cidade}
              </p>
            )}
            {juntada.anuncios.length > 0 ? (
              !aoLado ? (
                <div
                  className={cn(
                    "grid pt-2 pb-6",
                    emColuna
                      ? "grid-cols-5 gap-x-4 gap-y-6 px-2"
                      : "grid-cols-2 gap-x-3 gap-y-4 px-4",
                  )}
                >
                  {pertoDeCasa !== null && (
                    <div
                      key={pertoDeCasa.id}
                      data-anuncio={pertoDeCasa.id}
                      className="col-span-2 min-w-0"
                    >
                      <CartaoDesapego
                        variante="destaque"
                        titulo={pertoDeCasa.titulo}
                        preco={pertoDeCasa.precoCents === null ? 0 : pertoDeCasa.precoCents / 100}
                        precoTexto={rotuloDoPreco(pertoDeCasa.precoCents)}
                        {...(pertoDeCasa.bairro !== null ? { bairro: pertoDeCasa.bairro } : {})}
                        {...(pertoDeCasa.criadoEm === null
                          ? {}
                          : { ha: haQuanto(pertoDeCasa.criadoEm) })}
                        fotos={pertoDeCasa.foto === null ? [] : [pertoDeCasa.foto]}
                        onAbrir={() => abrir(pertoDeCasa.id)}
                      >
                        <BotaoCoracao
                          on={pertoDeCasa.salvo}
                          onClick={() => alternarSalvo(pertoDeCasa.id, pertoDeCasa.salvo)}
                          className="absolute top-2 right-2"
                        />
                      </CartaoDesapego>
                    </div>
                  )}
                  {juntada.anuncios
                    .filter((anuncio) => anuncio.id !== pertoDeCasa?.id)
                    .map((anuncio) => (
                      <div key={anuncio.id} data-anuncio={anuncio.id}>
                        <CartaoDesapego
                          variante="grade"
                          className="mb-0"
                          titulo={anuncio.titulo}
                          preco={anuncio.precoCents === null ? 0 : anuncio.precoCents / 100}
                          precoTexto={rotuloDoPreco(anuncio.precoCents)}
                          bairro={[
                            anuncio.bairro ?? anuncio.cidade,
                            anuncio.criadoEm === null ? null : haQuanto(anuncio.criadoEm),
                          ]
                            .filter(Boolean)
                            .join(", ")}
                          fotos={anuncio.foto === null ? [] : [anuncio.foto]}
                          onAbrir={() => abrir(anuncio.id)}
                        >
                          <BotaoCoracao
                            on={anuncio.salvo}
                            onClick={() => alternarSalvo(anuncio.id, anuncio.salvo)}
                            className="absolute top-1.5 right-1.5"
                          />
                        </CartaoDesapego>
                      </div>
                    ))}
                </div>
              ) : (
                <Lista variante="linhas" className="mt-2">
                  {juntada.anuncios.map((anuncio) => (
                    <LinhaDeDesapego
                      key={anuncio.id}
                      anuncio={anuncio}
                      atual={idDaRota !== "" && anuncio.id === idDaRota}
                      aoAbrir={() => abrir(anuncio.id)}
                    />
                  ))}
                </Lista>
              )
            ) : (
              <Estado
                tipo="vazio"
                ilustracao="busca"
                titulo={
                  procurando
                    ? `Nada sobre “${filtros.q.trim()}” ainda`
                    : ativos > 0
                      ? "Nada com esses filtros agora"
                      : "Nenhum desapego por enquanto"
                }
                descricao={
                  temRecorte
                    ? "Tire um filtro ou anuncie o desapego que você procura."
                    : "Anuncie o primeiro desapego da cidade."
                }
                acao="Anunciar desapego"
                onAcao={anunciar}
                acaoSecundaria={
                  temRecorte ? (
                    <Botao variante="texto" onClick={limparTudo}>
                      {rotuloLimpar}
                    </Botao>
                  ) : undefined
                }
                className="mx-auto max-w-2xl"
              />
            )}

            {(consulta.hasNextPage || erroDePagina) && (
              <div className="min-w-0 px-4 pt-4">
                {erroDePagina && (
                  <p role="alert" className="pb-2 text-center text-corpo-p text-fechado">
                    Não foi possível carregar mais.
                  </p>
                )}
                {consulta.hasNextPage ? (
                  <Botao
                    variante="texto"
                    cheio
                    carregando={consulta.isFetchingNextPage}
                    textoCarregando="Carregando"
                    onClick={() => void consulta.fetchNextPage()}
                  >
                    Carregar mais
                  </Botao>
                ) : (
                  erroDePagina && (
                    <Botao variante="texto" cheio onClick={() => void consulta.fetchNextPage()}>
                      {TEXTOS.acoes.tentarDeNovo}
                    </Botao>
                  )
                )}
              </div>
            )}
          </>
        )}
      </div>

      <FolhaDeFiltros
        aberta={filtrosAbertos}
        onFechar={() => setFiltrosAbertos(false)}
        filtros={filtros}
        aoAplicar={irPara}
      />
    </section>
  )
}
