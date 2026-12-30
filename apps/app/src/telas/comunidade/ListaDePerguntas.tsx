import { useLocation, useNavigate } from "@tanstack/react-router"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import {
  type FiltroDePerguntas,
  type PerguntaDaLista,
  TOPICOS_DAS_PERGUNTAS,
} from "@/lib/dados/perguntas"
import { useBusca } from "@/src/busca/consulta"
import { termoAceito } from "@/src/busca/termo-url"
import {
  Botao,
  CampoBusca,
  Chip,
  classeDaLista,
  contar,
  Escolha,
  Esqueleto,
  Estado,
  LinhaPergunta,
  Lista,
  MuralPergunta,
  TEXTOS,
  useDisposicao,
  useRolagemGuardada,
  useTeclado,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { consumirFocoNaLinhaPorSeta, limparLinhaPorSeta } from "@/src/navegacao/teclado"
import { perfilDoAutor } from "@/src/perguntas/acoes"
import { useCidadeSemPerguntas, usePerguntas, usePerguntasSalvas } from "@/src/perguntas/consulta"
import {
  avisaComDados,
  escondeDadosPorPermissao,
  mensagemDaFalha,
  pausadaSemDado,
} from "@/src/perguntas/estado"
import {
  lerFiltrosDaComunidade,
  lerFiltrosDaOrigem,
  urlDaComunidade,
} from "@/src/perguntas/filtros"
import { juntarPerguntas, LIMITE_DA_BUSCA } from "@/src/perguntas/lista"
import {
  abrirJaIndicando,
  abrirPergunta,
  irParaFiltrosDaLista,
  irParaPerguntar,
} from "@/src/perguntas/navegacao"
import {
  chaveDaMemoriaDaLista,
  consumirLinhaDeOrigem,
  guardarLinhaDeOrigem,
  seletorDaLinha,
} from "@/src/perguntas/origem"
import { abrirPerfil } from "@/src/perguntas/perfil"
import { estadoDaSalva } from "@/src/perguntas/salvar"
import { useAlternarSalvaPergunta } from "@/src/perguntas/useSalvar"
import { escopoDaConta } from "@/src/sessao/cache"
import { quandoDe } from "@/src/telas/comum"
import { BotaoSalvarDaPergunta } from "./BotaoSalvarDaPergunta"
import { AvisoDeFalha, SemConexao } from "./Estados"
import { FalhaDaLista, LinhaDaLista } from "./LinhasDaPergunta"
import { RostoDoNegocio } from "./RostoDoNegocio"

/* sem rede, a seção só não aparece */
const SempreVoltam = lazy(() => import("./SempreVoltam").catch(() => ({ default: () => null })))

const FILTROS: readonly { id: FiltroDePerguntas; rotulo: string }[] = [
  { id: "ajuda", rotulo: "Precisam de ajuda" },
  { id: "resolvidas", rotulo: "Resolvidas" },
  { id: "minhas", rotulo: "Minhas" },
]

const ASSUNTOS: readonly (readonly [string, string])[] = [
  ["todos", "Todos os assuntos"],
  ...TOPICOS_DAS_PERGUNTAS.map((topico) => [topico.id, topico.rotulo] as const),
]

function haQuanto(criadaEm: string): string {
  const instante = Date.parse(criadaEm)
  return Number.isNaN(instante) ? "" : quandoDe(instante)
}

function situacaoDasRespostas(pergunta: PerguntaDaLista): string {
  return pergunta.respostas > 0
    ? contar(pergunta.respostas, "resposta", "respostas")
    : "Sem resposta ainda"
}

export function ListaDePerguntas({
  aoLado = false,
  aoFechar,
}: {
  aoLado?: boolean
  /** no computador, Esc fecha a conversa aberta ao lado */
  aoFechar?: (() => void) | undefined
}) {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const escopo = escopoDaConta()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const prefixoDaPergunta = "/pergunta/"
  const idDaRota =
    aoLado && localizacao.pathname.startsWith(prefixoDaPergunta)
      ? decodeURIComponent(localizacao.pathname.slice(prefixoDaPergunta.length))
      : ""
  const origemLateral = (localizacao.state as { origem?: unknown }).origem
  const filtros = aoLado
    ? lerFiltrosDaOrigem(origemLateral)
    : lerFiltrosDaComunidade(localizacao.searchStr)
  const [texto, setTexto] = useState(filtros.q)
  const procurando = filtros.q !== ""
  const raiz = useRef<HTMLElement>(null)
  const [linhaParaFocar, setLinhaParaFocar] = useState<string | null>(null)

  useEffect(() => {
    if (filtros.q !== texto.trim()) setTexto(filtros.q)
  }, [filtros.q, texto])

  const aceito = termoAceito(filtros.q) ?? ""
  const [termo, setTermo] = useState(aceito)
  useEffect(() => {
    if (aceito === "") {
      setTermo("")
      return
    }
    const relogio = window.setTimeout(() => setTermo(aceito), 300)
    return () => window.clearTimeout(relogio)
  }, [aceito])

  const busca = useBusca(termo)
  const lista = usePerguntas(filtros.filtro, !procurando, filtros.topico)
  const recorteInicial = !procurando && filtros.filtro === "ajuda" && filtros.topico === ""
  /* cidade sem pergunta nenhuma: não há o que buscar nem filtrar */
  const { vazia: cidadeVazia, conferindo } = useCidadeSemPerguntas(recorteInicial)
  const semRecorte = recorteInicial && (cidadeVazia || conferindo)
  const alternarSalva = useAlternarSalvaPergunta()
  const salvasConsulta = usePerguntasSalvas()
  const salvas = salvasConsulta.data

  const semPermissaoNaLista = escondeDadosPorPermissao(lista)
  const juntada =
    procurando || semPermissaoNaLista || lista.data === undefined
      ? null
      : juntarPerguntas(lista.data.pages)
  const pausadaNaLista =
    !procurando && juntada === null && !semPermissaoNaLista && pausadaSemDado(lista)
  const erroGeral =
    !procurando && juntada === null && !pausadaNaLista && !semPermissaoNaLista && lista.isError
      ? lista.error
      : null
  const erroDeAcesso = semPermissaoNaLista ? lista.error : null
  const erroDeReleitura =
    !procurando && juntada !== null && !semPermissaoNaLista && avisaComDados(lista)
      ? lista.error
      : null
  const erroDePagina = !procurando && !semPermissaoNaLista && lista.isFetchNextPageError
  const carregando =
    !procurando && !pausadaNaLista && !semPermissaoNaLista && juntada === null && lista.isPending

  const buscaPronta = termo !== "" && termo === aceito
  const pausadaNaBusca = pausadaSemDado(busca)
  const buscaSemPermissao = escondeDadosPorPermissao(busca)
  const resultados = busca.data?.perguntas ?? []
  const buscaComDados = busca.data !== undefined && !buscaSemPermissao
  const linhasProntas = aoLado
    ? false
    : procurando
      ? aceito !== "" && buscaPronta && buscaComDados && resultados.length > 0
      : juntada !== null && juntada.perguntas.length > 0

  const origem = urlDaComunidade(filtros)
  const chaveMemoria = chaveDaMemoriaDaLista(escopo, filtros)
  const rolagem = useRolagemGuardada(`perguntas:${chaveMemoria}`, localizacao.pathname)
  const idsDaLista = procurando
    ? aceito !== "" && buscaPronta && buscaComDados
      ? resultados.map((pergunta) => pergunta.id)
      : []
    : (juntada?.perguntas.map((pergunta) => pergunta.id) ?? [])
  const temItensDaLista = idsDaLista.length > 0

  useEffect(() => {
    if (!linhasProntas || localizacao.pathname !== "/comunidade") return
    const linha = consumirLinhaDeOrigem(chaveMemoria)
    if (linha !== null) setLinhaParaFocar(linha)
  }, [linhasProntas, chaveMemoria, localizacao.pathname])

  // biome-ignore lint/correctness/useExhaustiveDependencies: repete quando os itens visíveis chegam
  useEffect(() => {
    if (linhaParaFocar === null) return
    const botao = raiz.current?.querySelector<HTMLButtonElement>(seletorDaLinha(linhaParaFocar))
    if (botao === null || botao === undefined) return
    botao.focus({ preventScroll: true })
    setLinhaParaFocar(null)
  }, [linhaParaFocar, linhasProntas])

  useEffect(() => {
    if (idDaRota === "" || !temItensDaLista) return
    const linha = raiz.current?.querySelector<HTMLButtonElement>(seletorDaLinha(idDaRota))
    if (linha === null || linha === undefined) return
    if (!consumirFocoNaLinhaPorSeta(idDaRota)) return
    linha.scrollIntoView({ block: "nearest" })
    linha.focus({ preventScroll: true })
  }, [idDaRota, temItensDaLista])

  const [vez, setVez] = useState(0)
  const emDestaque = !aoLado && !emColuna && filtros.filtro === "ajuda"
  const esperando = emDestaque
    ? (juntada?.perguntas.filter((pergunta) => pergunta.respostas === 0 && !pergunta.propria) ?? [])
    : []
  const posicaoDoDestaque = esperando.length === 0 ? 0 : vez % esperando.length
  const destaque = esperando[posicaoDoDestaque] ?? null
  const perfilDoDestaque = destaque === null ? null : perfilDoAutor(destaque)
  const detalheDoDestaque =
    destaque === null
      ? ""
      : [perfilDoDestaque === null ? destaque.autor : "", haQuanto(destaque.criadaEm)]
          .filter((parte) => parte !== "")
          .join(", ")
          .concat(destaque.seguem > 1 ? `. ${destaque.seguem} famílias querem saber.` : "")

  const irPara = (novos: typeof filtros) => {
    irParaFiltrosDaLista({
      navegar,
      aoLado,
      caminho: localizacao.pathname,
      novos,
    })
  }
  const mudarTexto = (valor: string) => {
    setTexto(valor)
    irPara({ ...filtros, q: valor.trim() })
  }
  const limparBusca = () => {
    setTexto("")
    irPara({ ...filtros, q: "" })
  }
  const abrir = (id: string, pelaSeta = false) => {
    if (!pelaSeta) limparLinhaPorSeta()
    guardarLinhaDeOrigem(chaveMemoria, id)
    void abrirPergunta({ navegar, id, origem, substituir: aoLado })
  }
  const perguntar = () => {
    void irParaPerguntar({ navegar, origem })
  }
  useTeclado(
    idsDaLista,
    idDaRota,
    abrir,
    aoLado && idDaRota !== "" ? aoFechar : undefined,
    emColuna,
  )

  const salvaDa = (id: string): boolean | undefined => {
    const estado = estadoDaSalva(salvas, id)
    if (estado === "desconhecida") return undefined
    return estado === "salva"
  }
  const alternarSalvar = (id: string): (() => void) | undefined => {
    const salva = salvaDa(id)
    if (salva === undefined) return undefined
    return () => alternarSalva.alternar(id, salva)
  }

  /* no celular, quem já tem resposta vem primeiro; quem espera e não está no destaque, depois */
  const gruposDoCelular = !emDestaque
    ? [{ titulo: "Perguntas", perguntas: juntada?.perguntas ?? [] }]
    : [
        {
          titulo: "Já têm resposta",
          perguntas: juntada?.perguntas.filter((pergunta) => pergunta.respostas > 0) ?? [],
        },
        {
          titulo: "Também esperam resposta",
          perguntas:
            juntada?.perguntas.filter(
              (pergunta) => pergunta.respostas === 0 && pergunta.id !== destaque?.id,
            ) ?? [],
        },
      ]

  const vazioDaLista = cidadeVazia
    ? {
        titulo: "Nenhuma pergunta ainda",
        descricao: "A primeira pode ser a sua.",
        acao: "Fazer a primeira pergunta",
        onAcao: perguntar,
      }
    : filtros.topico !== ""
      ? {
          titulo: "Nenhuma pergunta deste assunto",
          descricao: "Veja os outros assuntos ou faça a sua pergunta.",
          acao: "Ver todos os assuntos",
          onAcao: () => irPara({ ...filtros, topico: "" }),
        }
      : filtros.filtro === "resolvidas"
        ? {
            titulo: "Nenhuma pergunta resolvida ainda",
            descricao: "Quando alguém marcar uma resposta que resolveu, ela aparece aqui.",
            acao: "Ver perguntas que precisam de ajuda",
            onAcao: () => irPara({ ...filtros, filtro: "ajuda" }),
          }
        : {
            titulo:
              filtros.filtro === "minhas"
                ? "Você ainda não perguntou nada"
                : "Nenhuma pergunta esperando resposta",
            descricao: "A próxima pode ser a sua.",
            acao: TEXTOS.acoes.fazerUmaPergunta,
            onAcao: perguntar,
          }

  return (
    <section
      ref={raiz}
      aria-label="Perguntas"
      data-lista=""
      className={cn(
        "min-w-0",
        emColuna && cn("flex h-full min-h-0 flex-none flex-col", classeDaLista(disposicao)),
      )}
    >
      {aoLado && (
        <div className="flex flex-none items-center justify-between gap-2 px-4 pb-2">
          <h2 className="disp text-titulo-2">Perguntas</h2>
          <Botao variante="tonal" tamanho="p" icone="add" onClick={perguntar}>
            Perguntar
          </Botao>
        </div>
      )}
      {/* no celular a busca abre no topo da Comunidade */}
      {emColuna && !semRecorte && (
        <div className="flex-none px-4">
          <CampoBusca
            id="perguntas-busca"
            valor={texto}
            onChange={mudarTexto}
            onLimpar={limparBusca}
            rotulo="Buscar pergunta"
            placeholder="Buscar pergunta"
          />
        </div>
      )}

      {!procurando && !semRecorte && (
        <div
          className={cn(
            "flex flex-none flex-wrap items-center",
            emColuna ? "gap-x-2 px-4 py-3" : "px-2 pt-1",
          )}
          role="toolbar"
          aria-label="Filtros de perguntas"
        >
          <Escolha
            rotulo="Assunto"
            icone="forum"
            valor={filtros.topico === "" ? "todos" : filtros.topico}
            ops={ASSUNTOS}
            onChange={(valor) => irPara({ ...filtros, topico: valor === "todos" ? "" : valor })}
          />
          {emColuna ? (
            FILTROS.map((filtro) => (
              <Chip
                key={filtro.id}
                on={filtros.filtro === filtro.id}
                onClick={() => irPara({ ...filtros, filtro: filtro.id })}
              >
                {filtro.rotulo}
              </Chip>
            ))
          ) : (
            <Escolha
              rotulo="Situação"
              icone="tune"
              valor={filtros.filtro}
              ops={FILTROS.map((filtro) => [filtro.id, filtro.rotulo] as const)}
              onChange={(valor) => irPara({ ...filtros, filtro: valor as FiltroDePerguntas })}
            />
          )}
        </div>
      )}

      <div
        ref={rolagem.ref}
        data-rolagem-lista=""
        onScroll={rolagem.onScroll}
        className={cn(emColuna && "min-h-0 flex-1 overflow-y-auto")}
      >
        {procurando && aceito === "" && (
          <p className="px-4 pt-3 text-corpo-p text-muted-foreground">
            Digite ao menos duas letras para buscar.
          </p>
        )}

        {procurando && aceito !== "" && pausadaNaBusca && (
          <SemConexao tentar={() => void busca.refetch()} className="mx-auto max-w-2xl" />
        )}

        {procurando && aceito !== "" && buscaSemPermissao && (
          <FalhaDaLista erro={busca.error} tentar={() => void busca.refetch()} />
        )}

        {procurando &&
          aceito !== "" &&
          !pausadaNaBusca &&
          !buscaSemPermissao &&
          (!buscaPronta || busca.isPending) && (
            <div className="px-4 pt-3">
              <Esqueleto variante="linha" />
              <Esqueleto variante="linha" />
            </div>
          )}

        {procurando &&
          aceito !== "" &&
          buscaPronta &&
          avisaComDados(busca) &&
          !buscaSemPermissao && (
            <AvisoDeFalha
              texto={mensagemDaFalha(busca.error, "lista")}
              tentar={() => void busca.refetch()}
              className="px-4 pt-3"
            />
          )}

        {procurando &&
          aceito !== "" &&
          buscaPronta &&
          busca.isError &&
          !buscaSemPermissao &&
          !buscaComDados && <FalhaDaLista erro={busca.error} tentar={() => void busca.refetch()} />}

        {procurando && aceito !== "" && buscaPronta && buscaComDados && resultados.length === 0 && (
          <Estado
            tipo="vazio"
            ilustracao="busca"
            titulo={TEXTOS.estados.semResultadoBusca(filtros.q)}
            descricao="Tente outra palavra ou faça uma nova pergunta."
            acao={TEXTOS.acoes.limparBusca}
            onAcao={limparBusca}
            acaoSecundaria={
              <Botao variante="texto" onClick={perguntar}>
                {TEXTOS.acoes.fazerUmaPergunta}
              </Botao>
            }
            className="mx-auto max-w-2xl"
          />
        )}

        {procurando && aceito !== "" && buscaPronta && buscaComDados && resultados.length > 0 && (
          <>
            {resultados.length >= LIMITE_DA_BUSCA && (
              <p role="status" className="px-4 pt-3 text-corpo-p text-muted-foreground">
                A busca mostra até {LIMITE_DA_BUSCA} perguntas. Refine o termo para encontrar
                outras.
              </p>
            )}
            <Lista variante="linhas" className="mt-3">
              {resultados.map((pergunta) => (
                <LinhaDaLista
                  key={pergunta.id}
                  id={pergunta.id}
                  titulo={pergunta.title}
                  descricao={
                    pergunta.respostas > 0
                      ? `${contar(pergunta.respostas, "resposta", "respostas")}${pergunta.resolvida ? " · Resolvida" : ""}`
                      : "Sem resposta ainda"
                  }
                  atual={idDaRota !== "" && pergunta.id === idDaRota}
                  salva={salvaDa(pergunta.id)}
                  salvando={alternarSalva.salvando(pergunta.id)}
                  aoAbrir={() => abrir(pergunta.id)}
                  aoAlternarSalvar={alternarSalvar(pergunta.id)}
                />
              ))}
            </Lista>
          </>
        )}

        {(carregando || conferindo) && (
          <div className="px-4 pt-2">
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
          </div>
        )}

        {pausadaNaLista && (
          <SemConexao tentar={() => void lista.refetch()} className="mx-auto max-w-2xl" />
        )}

        {erroDeAcesso !== null && (
          <FalhaDaLista erro={erroDeAcesso} tentar={() => void lista.refetch()} />
        )}

        {erroGeral !== null && (
          <FalhaDaLista erro={erroGeral} tentar={() => void lista.refetch()} />
        )}

        {erroDeReleitura !== null && (
          <AvisoDeFalha
            texto={mensagemDaFalha(erroDeReleitura, "lista")}
            tentar={() => void lista.refetch()}
            className="px-4 pt-3"
          />
        )}

        {!procurando && !conferindo && juntada !== null && (
          <>
            {emColuna && !aoLado && !cidadeVazia && juntada.cidade !== "" && (
              <p className="px-4 pt-1 text-corpo-p text-muted-foreground">
                Perguntas de {juntada.cidade}
              </p>
            )}

            {destaque !== null && (
              <div data-pergunta={destaque.id}>
                <MuralPergunta
                  className="mt-2"
                  rotulo="Ninguém respondeu ainda"
                  titulo={destaque.titulo}
                  detalhe={detalheDoDestaque}
                  autor={
                    perfilDoDestaque === null
                      ? undefined
                      : {
                          nome: destaque.autor,
                          onAbrir: () =>
                            void abrirPerfil({ navegar, id: perfilDoDestaque, origem }),
                        }
                  }
                  posicao={
                    esperando.length > 1
                      ? {
                          atual: posicaoDoDestaque + 1,
                          total: esperando.length,
                          temMais: lista.hasNextPage,
                        }
                      : undefined
                  }
                  onOutra={() => setVez(posicaoDoDestaque + 1)}
                  onConheco={() => {
                    abrirJaIndicando(destaque.id)
                    abrir(destaque.id)
                  }}
                  onVer={() => abrir(destaque.id)}
                />
              </div>
            )}

            {recorteInicial && !aoLado && !cidadeVazia && (
              <Suspense>
                <SempreVoltam abrir={abrir} />
              </Suspense>
            )}

            {!emColuna &&
              gruposDoCelular.map(
                (grupo) =>
                  grupo.perguntas.length > 0 && (
                    <section key={grupo.titulo} aria-label={grupo.titulo}>
                      {emDestaque && (
                        <h2 className="disp px-4 pt-8 text-titulo-3">{grupo.titulo}</h2>
                      )}
                      <Lista variante="soltas">
                        {grupo.perguntas.map((pergunta) => {
                          const salva = salvaDa(pergunta.id)
                          const aoAlternar = alternarSalvar(pergunta.id)
                          const detalhe = [
                            situacaoDasRespostas(pergunta),
                            haQuanto(pergunta.criadaEm),
                            pergunta.grupo !== null ? `no grupo ${pergunta.grupo.nome}` : "",
                          ]
                          const marca = [
                            pergunta.propria ? "Sua pergunta" : "",
                            pergunta.resolvida ? "Resolvida" : "",
                          ]
                          return (
                            <div key={pergunta.id} data-pergunta={pergunta.id}>
                              <LinhaPergunta
                                titulo={pergunta.titulo}
                                trecho={pergunta.destaque?.trecho}
                                miniatura={
                                  pergunta.destaque?.negocio && (
                                    <RostoDoNegocio negocio={pergunta.destaque.negocio} />
                                  )
                                }
                                detalhe={detalhe.filter((parte) => parte !== "").join(", ")}
                                marca={marca.filter((parte) => parte !== "").join(", ")}
                                direita={
                                  salva !== undefined && aoAlternar !== undefined ? (
                                    <BotaoSalvarDaPergunta
                                      titulo={pergunta.titulo}
                                      salva={salva}
                                      salvando={alternarSalva.salvando(pergunta.id)}
                                      aoAlternar={aoAlternar}
                                    />
                                  ) : undefined
                                }
                                onClick={() => abrir(pergunta.id)}
                              />
                            </div>
                          )
                        })}
                      </Lista>
                    </section>
                  ),
              )}

            {juntada.perguntas.length > 0 ? (
              emColuna && (
                <Lista variante="linhas" className="mt-2">
                  {juntada.perguntas.map((pergunta) => {
                    const partes = [
                      pergunta.assunto,
                      situacaoDasRespostas(pergunta),
                      pergunta.grupo !== null ? `No grupo ${pergunta.grupo.nome}` : "",
                      pergunta.propria ? "Sua pergunta" : "",
                      pergunta.resolvida ? "Resolvida" : "",
                    ]
                    return (
                      <LinhaDaLista
                        key={pergunta.id}
                        id={pergunta.id}
                        titulo={pergunta.titulo}
                        descricao={partes.filter((parte) => parte !== "").join(" · ")}
                        atual={idDaRota !== "" && pergunta.id === idDaRota}
                        salva={salvaDa(pergunta.id)}
                        salvando={alternarSalva.salvando(pergunta.id)}
                        aoAbrir={() => abrir(pergunta.id)}
                        aoAlternarSalvar={alternarSalvar(pergunta.id)}
                      />
                    )
                  })}
                </Lista>
              )
            ) : (
              <Estado
                tipo="vazio"
                ilustracao="docs"
                titulo={vazioDaLista.titulo}
                descricao={vazioDaLista.descricao}
                acao={vazioDaLista.acao}
                onAcao={vazioDaLista.onAcao}
                className="mx-auto max-w-2xl"
              />
            )}

            {(lista.hasNextPage || erroDePagina) && (
              <div className="min-w-0 px-4 pt-4">
                {erroDePagina && (
                  <p role="alert" className="pb-2 text-center text-corpo-p text-fechado">
                    Não foi possível carregar mais.
                  </p>
                )}
                {lista.hasNextPage ? (
                  <Botao
                    variante="texto"
                    cheio
                    carregando={lista.isFetchingNextPage}
                    textoCarregando="Carregando"
                    onClick={() => void lista.fetchNextPage()}
                  >
                    Ver mais
                  </Botao>
                ) : (
                  erroDePagina && (
                    <Botao variante="texto" cheio onClick={() => void lista.fetchNextPage()}>
                      {TEXTOS.acoes.tentarDeNovo}
                    </Botao>
                  )
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
