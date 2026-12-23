import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { AnuncioDaLista } from "@/lib/dados/mercado"
import { rotuloDaSituacao, rotuloDoPreco } from "@/src/desapegos/anuncio"
import { rotuloDaCondicao } from "@/src/desapegos/catalogo"
import { juntarDesapegos, useDesapegos } from "@/src/desapegos/consulta"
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
import {
  Botao,
  CampoBusca,
  Chip,
  Esqueleto,
  Estado,
  FotoDesapego,
  LinhaAjuste,
  Lista,
  TEXTOS,
} from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { AvisoDeFalha, SemConexao } from "./Estados"
import { FolhaDeFiltros } from "./FolhaDeFiltros"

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

function LinhaDeDesapego({ anuncio, aoAbrir }: { anuncio: AnuncioDaLista; aoAbrir: () => void }) {
  const fotos = anuncio.foto === null ? [] : [anuncio.foto]
  return (
    <div data-anuncio={anuncio.id} className="min-w-0">
      <LinhaAjuste
        icone="sell"
        titulo={`${rotuloDoPreco(anuncio.precoCents)} · ${anuncio.titulo}`}
        desc={descricaoCurta(anuncio)}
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
export function Desapegos({ aoLado = false }: { aoLado?: boolean }) {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const escopo = escopoDaConta()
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
  const abrir = (id: string) => {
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
  const rotuloLimpar =
    procurando && ativos > 0
      ? "Limpar filtros e busca"
      : procurando
        ? TEXTOS.acoes.limparBusca
        : "Limpar filtros"

  return (
    <section ref={raiz} aria-label="Desapegos" className="min-w-0">
      {aoLado && (
        <div className="flex items-center justify-between gap-2 px-4 pb-2">
          <h2 className="disp text-titulo-2">Desapegos</h2>
        </div>
      )}
      <div className="px-4">
        <CampoBusca
          id="desapegos-busca"
          valor={texto}
          onChange={mudarTexto}
          onLimpar={limparBusca}
          rotulo="Buscar desapego"
          placeholder="Buscar desapego"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <Chip menu icone="tune" conta={ativos} onClick={() => setFiltrosAbertos(true)}>
          Filtrar
        </Chip>
        {ativos > 0 && (
          <Botao variante="texto" tamanho="p" onClick={limparFiltros}>
            Limpar filtros
          </Botao>
        )}
      </div>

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
          {juntada.cidade !== null && juntada.cidade !== "" && (
            <p className="px-4 pt-1 text-corpo-p text-muted-foreground">
              Desapegos de {juntada.cidade}
            </p>
          )}
          {juntada.anuncios.length > 0 ? (
            <Lista variante="linhas" className="mt-2">
              {juntada.anuncios.map((anuncio) => (
                <LinhaDeDesapego
                  key={anuncio.id}
                  anuncio={anuncio}
                  aoAbrir={() => abrir(anuncio.id)}
                />
              ))}
            </Lista>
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

      <FolhaDeFiltros
        aberta={filtrosAbertos}
        onFechar={() => setFiltrosAbertos(false)}
        filtros={filtros}
        aoAplicar={irPara}
      />
    </section>
  )
}
