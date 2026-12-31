import { useLocation, useNavigate } from "@tanstack/react-router"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import {
  ArteNome,
  Botao,
  CampoBusca,
  CartaoMural,
  Chip,
  classeDaLista,
  contar,
  Esqueleto,
  Estado,
  Icon,
  LinhaCatalogo,
  Lista,
  MuralDeNegocios,
  type Negocio,
  TEXTOS,
  useDisposicao,
  useRolagemGuardada,
  useTeclado,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { formaDaCategoria, iconeDaCategoria } from "@/src/inicio/categorias"
import { lerTopoDaLista } from "@/src/navegacao/rolagem-coluna"
import { consumirFocoNaLinhaPorSeta, limparLinhaPorSeta } from "@/src/navegacao/teclado"
import { statusDoNegocio } from "@/src/negocios/atendimento"
import { segmento } from "@/src/negocios/busca"
import { juntarNegocios, useNegocios } from "@/src/negocios/consulta"
import { estadoDaFalha } from "@/src/negocios/falha"
import {
  buscaDoRoteador,
  escolhidos,
  FILTROS_DE_NEGOCIOS_VAZIOS,
  type FiltrosDeNegocios,
  filtrarNegocios,
  grupoDe,
  lerFiltrosDaLocalizacao,
  semVilaDeFora,
  temFiltroAtivo,
} from "@/src/negocios/filtros"
import {
  destinoDaSugestao,
  destinoDosFiltrosDaLista,
  estadoComOrigemDaSugestao,
} from "@/src/negocios/navegacao"
import {
  atalhoDaCategoria,
  fatosDaLinha,
  ORDENS,
  ordenarNegocios,
  rotuloDoAtendimento,
} from "@/src/negocios/opcoes"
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
import {
  alternar,
  alternarAtendimento,
  opcoesDeAtendimento,
  opcoesDeQuando,
  opcoesDeTipo,
  oQueTirar,
  quandoDaBarra,
} from "@/src/negocios/recorte"
import { useChamar } from "@/src/negocios/useChamar"
import { useAlternarSalvo } from "@/src/negocios/useSalvar"
import { escopoDaConta } from "@/src/sessao/cache"
import { CriarFlutuante } from "@/src/telas/CriarFlutuante"
import { CaminhoDosLugares } from "@/src/telas/lugares/CaminhoDosLugares"
import { VILA_DE_MANAUS } from "@/src/voce/vila-militar"
import { FalhaDeLeitura, SemConexao } from "./FalhaDeLeitura"
import type { FolhaDaLista } from "./FolhasDaLista"
import { QuemJaChamou } from "./QuemJaChamou"

const FolhasDaLista = lazy(() =>
  import("./FolhasDaLista").then((modulo) => ({ default: modulo.FolhasDaLista })),
)

/** Linhas desenhadas de cada vez; o resto entra ao chegar no fim. */
const PASSO_DE_LINHAS = 40
const NO_MURAL = 6
const VALIDADE_DAS_FOTOS_MS = 4 * 60_000

/** Quantas linhas cada recorte já mostrou, para a volta da ficha cair no mesmo lugar. */
const linhasMostradas = new Map<string, number>()

function comoNegocio(negocio: ResumoDoNegocio): Negocio {
  return {
    nome: negocio.nome,
    tipo: segmento(negocio),
    icone: iconeDaCategoria(negocio.categoria),
    /* com vários bairros atendidos, nenhum é "o" bairro do negócio */
    ...(negocio.bairros?.length === 1 ? { bairro: negocio.bairros[0] } : {}),
    fotos: (negocio.fotosDaLinha ?? (negocio.foto === undefined ? [] : [negocio.foto])).map(
      (src) => ({ tipo: "foto", src, largura: 1, altura: 1 }),
    ),
  }
}

function Arte({ negocio, mini = false }: { negocio: ResumoDoNegocio; mini?: boolean }) {
  return (
    <ArteNome
      id={negocio.id}
      nome={negocio.nome}
      forma={formaDaCategoria(negocio.categoria)}
      icone={iconeDaCategoria(negocio.categoria)}
      mini={mini}
    />
  )
}

/** Um de cada tipo, com foto; faltando foto, completa com as iniciais dos primeiros. */
function escolherMural(negocios: readonly ResumoDoNegocio[]): readonly ResumoDoNegocio[] {
  const tipos = new Set<string>()
  const variados = negocios.filter((negocio) => {
    if (negocio.foto === undefined || tipos.has(segmento(negocio))) return false
    tipos.add(segmento(negocio))
    return true
  })
  if (variados.length >= 4) return variados.slice(0, NO_MURAL)
  if (negocios.length < 4) return []
  const resto = negocios.filter((negocio) => !variados.includes(negocio))
  return [...variados, ...resto].slice(0, NO_MURAL)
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

/** Fim do trecho desenhado: rolar até aqui, ou tocar, mostra mais. */
function MaisLinhas({ aoVer }: { aoVer: () => void }) {
  const fim = useRef<HTMLDivElement>(null)
  const ver = useRef(aoVer)
  ver.current = aoVer
  useEffect(() => {
    const alvo = fim.current
    if (alvo === null || typeof IntersectionObserver === "undefined") return
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (entrada?.isIntersecting) ver.current()
      },
      { rootMargin: "600px" },
    )
    observador.observe(alvo)
    return () => observador.disconnect()
  }, [])
  return (
    <div ref={fim} className="px-4 pt-4">
      <Botao variante="texto" cheio onClick={aoVer}>
        Ver mais
      </Botao>
    </div>
  )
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
  const consulta = useNegocios(null)
  const semPermissao = consulta.isError && estadoDaFalha(consulta.error) === "sem-permissao"
  const erroDeAcesso = semPermissao ? consulta.error : null
  const juntada =
    erroDeAcesso !== null || consulta.data === undefined
      ? null
      : juntarNegocios(consulta.data.pages)
  const daCidade = juntada?.negocios ?? []
  const doEndereco = lerFiltrosDaLocalizacao(localizacao)
  const filtros = semVilaDeFora(doEndereco, daCidade)
  const alternarSalvo = useAlternarSalvo()
  const { chamar, chamando } = useChamar()
  const [texto, setTexto] = useState(filtros.q)
  const raiz = useRef<HTMLElement>(null)
  const rolagemAplicada = useRef(false)
  const memoriaDaChave = useRef<string | null>(null)
  const [linhaParaFocar, setLinhaParaFocar] = useState<string | null>(null)
  const [folha, setFolha] = useState<FolhaDaLista | null>(null)
  const chaveMemoria = chaveDaMemoriaDaLista(escopo, doEndereco)
  const [folhaJaAberta, setFolhaJaAberta] = useState(false)
  if (folha !== null && !folhaJaAberta) setFolhaJaAberta(true)
  const [, redesenhar] = useState(0)
  const mostradas = linhasMostradas.get(chaveMemoria) ?? PASSO_DE_LINHAS
  const rolagem = useRolagemGuardada(`negocios:${chaveMemoria}`, localizacao.pathname)
  const prefixoDoNegocio = "/negocio/"
  const idDaRota =
    aoLado && localizacao.pathname.startsWith(prefixoDoNegocio)
      ? decodeURIComponent(localizacao.pathname.slice(prefixoDoNegocio.length))
      : ""

  useEffect(() => {
    if (filtros.q !== texto.trim()) setTexto(filtros.q)
  }, [filtros.q, texto])

  const podeBuscarProxima = deveBuscarProximaPagina({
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
        const topo = consumirRolagemDaLista(escopo, doEndereco)
        if (rolavel !== null && topo > 0) rolavel.scrollTop = topo
      }
    }
    if (aoLado || memoriaDaChave.current === chaveMemoria) return
    memoriaDaChave.current = chaveMemoria
    const linha = consumirLinhaDeOrigem(escopo, doEndereco)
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

  /* a URL assinada da foto vale 5 minutos: a lista parada mais do que isso é relida */
  const relerFotos = () => {
    if (consulta.isFetching || Date.now() - consulta.dataUpdatedAt < VALIDADE_DAS_FOTOS_MS) return
    void consulta.refetch()
  }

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
    guardarOrigemDaLista(escopo, doEndereco, id, topo)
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
    juntada !== null && consulta.hasNextPage && consulta.fetchStatus === "paused"
  const resultadoParcial = juntada !== null && (erroDePagina || semConexaoNaBusca)
  const procurando = juntada !== null && !semPermissao && consulta.hasNextPage && !resultadoParcial
  const grupo = grupoDe(filtros.grupo)
  const categorias = juntada?.categorias ?? []
  const categoriaEscolhida = categorias.find((item) => item.id === filtros.categoria)?.nome
  const visiveis = ordenarNegocios(filtrarNegocios(daCidade, filtros), filtros.ordem)
  const temTipos = opcoesDeTipo(daCidade, filtros).length > 0
  const temBairros = daCidade.some((negocio) => (negocio.bairros?.length ?? 0) > 0)
  const atalho = atalhoDaCategoria(filtros.categoria)
  const mostrarAtalho =
    atalho !== null &&
    opcoesDeAtendimento(daCidade, filtros).some((opcao) => opcao.valor === atalho)
  const quando = quandoDaBarra(opcoesDeQuando(daCidade, filtros))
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

  const cidade = juntada?.cidade ?? ""
  /* só quem mora na vila recebe a marca: sem ela, o chip nem existe */
  const temVila = daCidade.some((negocio) => negocio.vila !== undefined)
  const naCidade = filtros.vila ? ` na ${VILA_DE_MANAUS}` : cidade === "" ? "" : ` em ${cidade}`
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
  const mural = !aoLado && !emColuna && !temFiltro ? escolherMural(visiveis) : []
  const comFotos = visiveis.filter((negocio) => negocio.foto !== undefined).length
  /* a linha aberta ao lado e a de onde a pessoa voltou precisam existir na tela */
  const linhas = visiveis.slice(
    0,
    Math.max(
      mostradas,
      idsDaLista.indexOf(idDaRota) + 5,
      linhaParaFocar === null ? 0 : idsDaLista.indexOf(linhaParaFocar) + 5,
    ),
  )
  const mostrarMais = () => {
    linhasMostradas.set(chaveMemoria, linhas.length + PASSO_DE_LINHAS)
    redesenhar((vez) => vez + 1)
  }
  const saidas = mostrarVazio && temFiltro ? oQueTirar(daCidade, filtros).slice(0, 2) : []
  const rotuloDaContagem = temMais
    ? `Mostrando ${contar(visiveis.length, "negócio", "negócios")}`
    : contar(visiveis.length, "negócio", "negócios")
  const ordemEscolhida = ORDENS.find((ordem) => ordem.id === filtros.ordem)?.rotulo ?? ""
  const textoDasFotos = comFotos === 0 ? "" : `, ${comFotos} com fotos`
  const rotuloDaEscolha = (escolhas: readonly string[], padrao: string) =>
    escolhas.length === 0
      ? padrao
      : `${escolhas[0]}${escolhas.length > 1 ? ` +${escolhas.length - 1}` : ""}`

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
      {(emColuna || cidadeSemNegocio) && (
        <div className={emColuna ? "flex-none" : "px-4 pt-4"}>
          {aoLado ? (
            <h2 className="disp text-titulo-2">Negócios</h2>
          ) : (
            <h1 className={cn("disp", emColuna ? "text-titulo-1" : "text-titulo-2")}>Negócios</h1>
          )}
          {cidade !== "" && (
            <p
              className={cn("text-muted-foreground", emColuna ? "mt-1 text-corpo" : "text-corpo-p")}
            >
              {cidade}
            </p>
          )}
        </div>
      )}
      {!cidadeSemNegocio && (
        <CampoBusca
          id="negocios-busca"
          valor={texto}
          onChange={mudarTexto}
          onLimpar={() => mudarTexto("")}
          rotulo="Buscar negócio ou serviço"
          placeholder="Buscar negócio ou serviço"
          className={emColuna ? "mt-3 flex-none" : "mx-4 mt-2"}
        />
      )}

      <div
        hidden={cidadeSemNegocio}
        className={cn(
          "sem-barra flex gap-2 overflow-x-auto",
          cidadeSemNegocio && "hidden",
          emColuna ? "flex-none py-2" : "vidro sticky top-0 z-20 px-4 py-2",
        )}
        role="toolbar"
        aria-label="Filtros"
      >
        <Chip
          on={escolhidos(filtros) > 0}
          icone="tune"
          conta={escolhidos(filtros)}
          aria-haspopup="dialog"
          onClick={() => setFolha("filtros")}
        >
          Filtros
        </Chip>
        {temVila && (
          <Chip
            on={filtros.vila}
            {...(filtros.vila ? { icone: "holiday_village" as const } : {})}
            onClick={() => irPara({ ...filtros, vila: !filtros.vila })}
          >
            {VILA_DE_MANAUS}
          </Chip>
        )}
        <Chip
          menu
          on={categoriaEscolhida !== undefined}
          aria-haspopup="dialog"
          aria-label={`Categoria: ${categoriaEscolhida ?? "todas"}`}
          onClick={() => setFolha("filtros")}
        >
          {categoriaEscolhida ?? "Categoria"}
        </Chip>
        {grupo !== null && (
          <Chip on icone={grupo.icone} onClick={() => irPara({ ...filtros, grupo: null })}>
            {grupo.rotulo}
          </Chip>
        )}
        {filtros.salvo && (
          <Chip on icone="bookmark" onClick={() => irPara({ ...filtros, salvo: false })}>
            Salvos
          </Chip>
        )}
        {temTipos && (
          <Chip
            menu
            on={filtros.tipos.length > 0}
            aria-haspopup="dialog"
            onClick={() => setFolha("tipo")}
          >
            {rotuloDaEscolha(filtros.tipos, "Tipo")}
          </Chip>
        )}
        {quando !== undefined && (
          <Chip
            on={quando.ligada}
            onClick={() =>
              irPara({
                ...filtros,
                atendimento: alternarAtendimento(filtros.atendimento, quando.valor),
              })
            }
          >
            {quando.rotulo}
          </Chip>
        )}
        {mostrarAtalho && (
          <Chip
            on={filtros.atendimento.includes(atalho)}
            onClick={() =>
              irPara({ ...filtros, atendimento: alternar(filtros.atendimento, atalho) })
            }
          >
            {rotuloDoAtendimento(atalho)}
          </Chip>
        )}
        {temBairros && (
          <Chip
            menu
            on={filtros.bairros.length > 0}
            aria-haspopup="dialog"
            onClick={() => setFolha("bairro")}
          >
            {rotuloDaEscolha(filtros.bairros, "Bairro")}
          </Chip>
        )}
      </div>

      <div
        ref={rolagem.ref}
        data-rolagem-lista=""
        onScroll={rolagem.onScroll}
        className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
      >
        {!aoLado && <CaminhoDosLugares categoria={filtros.categoria} />}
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
              Carregando os negócios
            </p>
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
          </div>
        )}

        {juntada !== null && !procurando && (
          <>
            {mural.length > 0 && (
              <section aria-label="Veja o trabalho antes de chamar">
                <div className="p-4">
                  <h1 className="disp text-display text-balance">
                    Veja o trabalho antes de chamar
                  </h1>
                  <p className="num mt-2 text-corpo text-muted-foreground">
                    {rotuloDaContagem}
                    {naCidade}
                    {textoDasFotos}
                  </p>
                </div>
                <MuralDeNegocios itens={mural}>
                  {(negocio, altura) => (
                    <CartaoMural
                      arte={<Arte negocio={negocio} />}
                      foto={negocio.foto}
                      nome={negocio.nome}
                      tipo={segmento(negocio)}
                      altura={altura}
                      onClick={() => abrir(negocio.id)}
                    />
                  )}
                </MuralDeNegocios>
                {comFotos > 0 && (
                  <div className="px-4 pt-3">
                    <Botao
                      variante="tonal"
                      cheio
                      icone="photo_library"
                      onClick={() =>
                        irPara({ ...FILTROS_DE_NEGOCIOS_VAZIOS, atendimento: ["foto"] })
                      }
                    >
                      Ver todos com fotos
                    </Botao>
                  </div>
                )}
              </section>
            )}
            {!aoLado && !emColuna && !temFiltro && (
              <QuemJaChamou
                negocios={visiveis}
                cidade={cidade}
                desenho={(negocio) => <Arte negocio={negocio} mini />}
                aoAbrir={abrir}
              />
            )}

            {(mostrarContagem || temFiltro) && !cidadeSemNegocio && (
              <div className={cn(!emColuna && "px-4", mural.length > 0 ? "pt-10" : "pt-2")}>
                {!emColuna &&
                  (mural.length > 0 ? (
                    <h2 className="disp text-titulo-2">Todos{naCidade}</h2>
                  ) : (
                    <h1 className="disp text-titulo-1">
                      {categoriaEscolhida ?? "Negócios"}
                      {naCidade}
                    </h1>
                  ))}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {mostrarContagem && (
                    <div className="flex items-center text-corpo-p text-muted-foreground">
                      <p className="num" aria-live="polite">
                        {temFiltro && !temMais
                          ? `${visiveis.length} de ${daCidade.length}`
                          : rotuloDaContagem}
                        {/* com o mural aberto, o total com fotos já está no alto */}
                        {!temFiltro && mural.length === 0 && textoDasFotos}
                      </p>
                      {temFiltro && (
                        <>
                          <span aria-hidden="true" className="pl-1">
                            ·
                          </span>
                          <Botao variante="texto" tamanho="p" className="px-1" onClick={limpar}>
                            {TEXTOS.acoes.limpar}
                          </Botao>
                        </>
                      )}
                    </div>
                  )}
                  <div className="ml-auto flex flex-wrap items-center">
                    {temFiltro && !mostrarContagem && (
                      <Botao variante="texto" tamanho="p" onClick={limpar}>
                        {TEXTOS.acoes.limpar}
                      </Botao>
                    )}
                    {visiveis.length > 1 && (
                      <Botao
                        variante="texto"
                        tamanho="p"
                        aria-haspopup="dialog"
                        aria-label={`Ordenar por: ${ordemEscolhida}`}
                        onClick={() => setFolha("ordem")}
                      >
                        {ordemEscolhida}
                        <Icon name="arrow_drop_down" />
                      </Botao>
                    )}
                  </div>
                </div>
              </div>
            )}

            {visiveis.length > 0 && (
              <Lista
                variante={emColuna ? "linhas" : "soltas"}
                className={emColuna ? "mx-0 mt-2" : "mt-1"}
              >
                {linhas.map((negocio) => (
                  <div key={negocio.id} data-negocio={negocio.id} data-linha={negocio.id}>
                    <LinhaCatalogo
                      negocio={comoNegocio(negocio)}
                      status={statusDoNegocio(negocio, filtros.atendimento.includes("amanha"))}
                      atributos={fatosDaLinha(negocio, filtros.atendimento)}
                      totalFotos={negocio.totalFotos}
                      semFoto={<Arte negocio={negocio} mini />}
                      salvo={negocio.salvo === true}
                      atual={aoLado && idDaRota === negocio.id}
                      {...(negocio.nota === undefined ? {} : { fala: negocio.nota.texto })}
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
                      {...(negocio.temWhatsApp === true
                        ? { onChamar: () => void chamar(negocio.id) }
                        : {})}
                      chamando={chamando === negocio.id}
                      aoFalharImagem={relerFotos}
                    />
                  </div>
                ))}
              </Lista>
            )}
            {linhas.length < visiveis.length && (
              <MaisLinhas key={linhas.length} aoVer={mostrarMais} />
            )}

            {mostrarVazio && (
              <Estado
                tipo="vazio"
                ilustracao={temFiltro ? "busca" : "casa"}
                titulo={temFiltro ? TEXTOS.estados.semNegocio : "Nenhum negócio ainda"}
                descricao={
                  temFiltro
                    ? saidas.length > 0
                      ? "Tire um destes para ver mais opções:"
                      : "Tire um filtro para ver mais opções."
                    : "Conhece alguém que trabalha bem? Sua indicação abre a lista da cidade."
                }
                {...(temFiltro
                  ? { acao: TEXTOS.acoes.limpar, onAcao: limpar }
                  : { acao: "Indicar um negócio", onAcao: abrirSugestao })}
                {...(saidas.length === 0
                  ? {}
                  : {
                      acaoSecundaria: (
                        <div className="flex flex-wrap justify-center gap-2">
                          {saidas.map((saida) => (
                            <Chip
                              key={saida.rotulo}
                              icone="close"
                              claro
                              contaNaOpcao={saida.conta}
                              aria-label={`Tirar ${saida.rotulo}: ${contar(saida.conta, "negócio", "negócios")}`}
                              onClick={() => irPara(saida.filtros)}
                            >
                              {saida.rotulo}
                            </Chip>
                          ))}
                        </div>
                      ),
                    })}
                className="mx-auto max-w-2xl"
              />
            )}

            {resultadoParcial && (
              <div role="alert" className={cn("px-4 pt-4", emColuna && "px-0")}>
                <p className="text-corpo-p text-fechado">
                  Resultado parcial: não foi possível carregar todos os negócios.
                </p>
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
            {!emColuna &&
              !temFiltro &&
              !temMais &&
              linhas.length > 0 &&
              linhas.length === visiveis.length && (
                <p className="num px-4 pt-6 text-center text-rotulo font-normal text-muted-foreground">
                  {visiveis.length === 1
                    ? "Esse é o único negócio"
                    : `Esses são todos os ${contar(visiveis.length, "negócio", "negócios")}`}
                  {cidade === "" ? "." : ` de ${cidade}.`}
                </p>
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
      {!cidadeSemNegocio && juntada !== null && <CriarFlutuante />}
      <Suspense fallback={null}>
        {folhaJaAberta && (
          <FolhasDaLista
            folha={folha}
            onFechar={() => setFolha(null)}
            negocios={daCidade}
            categorias={categorias}
            filtros={filtros}
            aoAplicar={irPara}
          />
        )}
      </Suspense>
    </section>
  )
}
