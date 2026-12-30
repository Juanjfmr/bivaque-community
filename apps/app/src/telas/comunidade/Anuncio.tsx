import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { enviarDenuncia } from "@/lib/dados/denuncias"
import {
  type AnuncioDetalhado,
  abrirInteresse,
  excluirAnuncio,
  mudarSituacao,
} from "@/lib/dados/mercado"
import { haQuanto } from "@/lib/ha-quanto"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { caminhoDaConversa } from "@/src/conversas/navegacao"
import {
  type AcaoDoSituacao,
  anuncioEncerradoParaOutro,
  descricaoDoEncerrado,
  enderecoDoDetalhe,
  rotuloDaRetirada,
  rotuloDaSituacao,
  rotuloDoPreco,
  textoDaAcaoConcluida,
  tituloDoEncerrado,
} from "@/src/desapegos/anuncio"
import { rotuloDaCategoria, rotuloDaCondicao, rotuloDoPagamento } from "@/src/desapegos/catalogo"
import { chaveDoAnuncio, useAnuncio } from "@/src/desapegos/consulta"
import { rotuloDaDisponibilidade } from "@/src/desapegos/datas"
import {
  falhaDaDenuncia,
  motivoDaDenunciaDoAnuncio,
  NOTA_MAXIMA,
  ROTULOS_DOS_MOTIVOS_DO_ANUNCIO,
} from "@/src/desapegos/denuncia"
import { acaoDePermissao, mensagemDaFalha, telaDaLeitura } from "@/src/desapegos/estado"
import { abrirEdicaoDoAnuncio, LISTA_DE_DESAPEGOS, voltarDaTela } from "@/src/desapegos/navegacao"
import { atualizarSituacaoNoCache, esquecerAnuncio, relerDesapegos } from "@/src/desapegos/situacao"
import { useAlternarSalvoDoAnuncio } from "@/src/desapegos/useSalvar"
import {
  BarraAcao,
  BarraVoltar,
  Botao,
  BotaoCoracao,
  Confirmacao,
  classeDaLista,
  Esqueleto,
  Estado,
  Icon,
  Lado,
  Menu,
  type NomeIcone,
  TEXTOS,
  useAvisos,
  useDisposicao,
  usePassou,
  useRolagemGuardada,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { compartilharTexto, textoComLink } from "@/src/navegacao/compartilhar"
import { consumirLinhaPorSeta } from "@/src/navegacao/teclado"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { FolhaDenunciar } from "@/src/telas/FolhaDeDenuncia"
import { FolhaFaltaUmPasso } from "@/src/telas/voce/FaltaUmPasso"
import { useFaltaUmPasso } from "@/src/voce/falta-um-passo"
import { Desapegos } from "./Desapegos"
import { AvisoDeFalha, SemConexao } from "./Estados"
import { JaVendeu } from "./JaVendeu"
import {
  ConviteDaFoto,
  CuidadoComGolpe,
  FolhaGerenciarAnuncio,
  FotosDoAnuncio,
} from "./PartesDoAnuncio"

function LinhaDeInformacao({
  icone,
  rotulo,
  valor,
}: {
  icone: NomeIcone
  rotulo: string
  valor: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
      <Icon name={icone} className="text-titulo-3 text-primary" />
      <dt className="w-28 flex-none text-corpo-p text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 flex-[1_1_6rem] text-corpo font-medium wrap-break-word">{valor}</dd>
    </div>
  )
}

function DetalheDoAnuncio({
  anuncio,
  voltar,
  origem,
  aoSairDoAr,
}: {
  anuncio: AnuncioDetalhado
  voltar: () => void
  origem: unknown
  aoSairDoAr: () => void
}) {
  const escopo = escopoDaConta()
  const navegar = useNavigate()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const alternarSalvo = useAlternarSalvoDoAnuncio()
  const caixa = useRef<HTMLDivElement>(null)
  const montado = useRef(true)
  const [fimDaFoto, rolado] = usePassou(true)
  const [gerenciando, setGerenciando] = useState(false)
  const [ocupada, setOcupada] = useState<AcaoDoSituacao | "excluir" | null>(null)
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false)
  const [pedindo, setPedindo] = useState(false)
  const nivelQueFalta = useFaltaUmPasso()
  const [avisandoPasso, setAvisandoPasso] = useState(false)
  const [denunciando, setDenunciando] = useState(false)
  const [enviandoDenuncia, setEnviandoDenuncia] = useState(false)
  const [denunciaEnviada, setDenunciaEnviada] = useState(false)
  const [erroDaDenuncia, setErroDaDenuncia] = useState<string | null>(null)
  const guardaSituacao = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "situacao", anuncio.id)),
  ).current
  const guardaInteresse = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "interesse", anuncio.id)),
  ).current
  const guardaDenuncia = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "denuncia", anuncio.id)),
  ).current

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  // O foco entra no título do anúncio ao abrir a tela; trocando pela seta, fica na linha da lista.
  useEffect(() => {
    if (typeof document === "undefined") return
    if (consumirLinhaPorSeta(anuncio.id)) return
    const titulo = caixa.current?.querySelector<HTMLElement>("h1")
    if (titulo === null || titulo === undefined) return
    titulo.tabIndex = -1
    titulo.focus({ preventScroll: true })
  }, [anuncio.id])

  const fotos =
    anuncio.fotos.length > 0 ? [...anuncio.fotos] : anuncio.foto === null ? [] : [anuncio.foto]
  const situacao = rotuloDaSituacao(anuncio)
  const categoria = rotuloDaCategoria(anuncio.categoria)
  const condicao = rotuloDaCondicao(anuncio.condicao) ?? "Não informada"
  const endereco = enderecoDoDetalhe(anuncio.endereco)
  const encerrado = anuncio.status === "sold" || anuncio.status === "closed"

  const enviar = () => {
    const caminho = caminhoComParametros("anuncio", { id: anuncio.id })
    if (caminho === null) return
    const resumo = [anuncio.titulo, rotuloDoPreco(anuncio.precoCents), anuncio.bairro]
      .filter(Boolean)
      .join(", ")
    void compartilharTexto(anuncio.titulo, textoComLink(resumo, caminho), avisar)
  }

  const editar = () => {
    void abrirEdicaoDoAnuncio({ navegar, id: anuncio.id, origem })
  }

  const executarSituacao = (acao: AcaoDoSituacao) => {
    if (guardaSituacao.ocupado()) return
    setOcupada(acao)
    void guardaSituacao
      .executar(() => mudarSituacao(anuncio.id, acao))
      .then((resultado) => {
        if (!montado.current) return
        setOcupada(null)
        if (resultado.tipo === "enviado") {
          atualizarSituacaoNoCache(cliente, escopo, anuncio.id, resultado.valor, anuncio.precoCents)
          void relerDesapegos(cliente, escopo)
          avisar({ texto: textoDaAcaoConcluida(acao, anuncio.precoCents) })
        } else if (resultado.tipo === "falha") {
          avisar({ texto: mensagemDaFalha(resultado.falha, "situacao"), tipo: "erro" })
        }
      })
  }

  const excluir = () => {
    if (guardaSituacao.ocupado()) return
    setOcupada("excluir")
    void guardaSituacao
      .executar(() => excluirAnuncio(anuncio.id))
      .then((resultado) => {
        if (montado.current) setOcupada(null)
        if (resultado.tipo === "enviado") {
          avisar({ texto: "Desapego excluído." })
          if (montado.current) voltar()
          esquecerAnuncio(cliente, escopo, anuncio.id)
        } else if (resultado.tipo === "falha") {
          avisar({ texto: mensagemDaFalha(resultado.falha, "excluir"), tipo: "erro" })
        }
      })
  }

  const interessar = () => {
    if (nivelQueFalta !== null) {
      setAvisandoPasso(true)
      return
    }
    if (guardaInteresse.ocupado()) return
    setPedindo(true)
    void guardaInteresse
      .executar(() => abrirInteresse(anuncio.id))
      .then((resultado) => {
        if (!montado.current) return
        setPedindo(false)
        if (resultado.tipo === "enviado") {
          const caminho = caminhoDaConversa(resultado.valor)
          if (caminho === null) avisar({ texto: "Conversa aberta com quem anunciou." })
          else void navegar({ href: caminho })
        } else if (resultado.tipo === "falha") {
          avisar({ texto: mensagemDaFalha(resultado.falha, "interesse"), tipo: "erro" })
        }
      })
  }

  const abrirDenuncia = () => {
    setErroDaDenuncia(null)
    setDenunciando(true)
  }

  const denunciar = (relato: { motivo: string; nota: string }) => {
    if (guardaDenuncia.ocupado()) return
    setErroDaDenuncia(null)
    setEnviandoDenuncia(true)
    void guardaDenuncia
      .executar(() =>
        enviarDenuncia({
          tipo: "listing",
          alvo: anuncio.id,
          motivo: motivoDaDenunciaDoAnuncio(relato.motivo),
          explicacao: relato.nota,
        }),
      )
      .then((resultado) => {
        if (!montado.current) return
        setEnviandoDenuncia(false)
        if (resultado.tipo === "enviado") {
          setDenunciaEnviada(true)
        } else if (resultado.tipo === "falha") {
          const falha = falhaDaDenuncia(resultado.falha)
          if (falha.tipo === "saiu-do-ar") {
            cliente.removeQueries({
              queryKey: chaveDoAnuncio(escopo, anuncio.id),
              exact: true,
            })
            void cliente.invalidateQueries({ queryKey: ["desapegos", escopo] })
            setDenunciando(false)
            aoSairDoAr()
          } else {
            setErroDaDenuncia(falha.texto)
          }
        }
      })
  }

  return (
    <div ref={caixa} className="min-w-0">
      <BarraVoltar
        titulo={anuncio.titulo}
        rolado={rolado}
        icone={emColuna ? "close" : "arrow_back"}
        rotulo={emColuna ? "Fechar o anúncio" : "Voltar para os desapegos"}
        onVoltar={voltar}
        direita={
          <>
            <BotaoCoracao
              on={anuncio.salvo}
              onClick={() => alternarSalvo(anuncio.id, anuncio.salvo)}
              className="bg-transparent text-foreground backdrop-blur-none"
            />
            <Menu
              rotulo="Opções do anúncio"
              avisado={denunciaEnviada}
              itens={[
                { icone: "share", rotulo: "Compartilhar", aoEscolher: enviar },
                ...(anuncio.meu || denunciaEnviada
                  ? []
                  : [
                      {
                        icone: "flag" as const,
                        rotulo: "Avisar um problema",
                        aoEscolher: abrirDenuncia,
                      },
                    ]),
              ]}
            />
          </>
        }
      />
      {/* a foto passa por baixo da barra, de ponta a ponta */}
      <div className={emColuna ? "mx-auto max-w-2xl overflow-hidden rounded-folha" : "-mt-16"}>
        <FotosDoAnuncio fotos={fotos} titulo={anuncio.titulo} comSetas={emColuna} />
      </div>

      <div className="mx-auto grid max-w-2xl gap-4 px-4 pt-4 pb-6">
        {anuncio.meu && <JaVendeu anuncio={anuncio} />}
        <section aria-label="Resumo do anúncio">
          {anuncio.meu && (
            <p className="mb-1 flex items-center gap-1 text-rotulo text-primary">
              <Icon name="check_circle" fill className="text-titulo-3" />
              <span>{situacao ?? "Seu anúncio"}</span>
            </p>
          )}
          <b className="num disp block text-titulo-1">{rotuloDoPreco(anuncio.precoCents)}</b>
          <h1 className="disp text-titulo-3 wrap-break-word outline-hidden">{anuncio.titulo}</h1>
          <span ref={fimDaFoto} aria-hidden="true" className="block h-px" />
          <p className="mt-1 text-corpo-p text-muted-foreground">
            {[
              categoria,
              anuncio.bairro ?? anuncio.cidade,
              anuncio.criadoEm === null ? "" : haQuanto(anuncio.criadoEm),
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          {anuncio.descricao !== null && anuncio.descricao.trim() !== "" && (
            <p className="mt-3 max-w-[62ch] text-corpo leading-6 whitespace-pre-wrap wrap-break-word">
              {anuncio.descricao}
            </p>
          )}
        </section>

        <dl className="divide-y divide-linha rounded-folha bg-card px-4">
          <LinhaDeInformacao icone="verified" rotulo="Condição" valor={condicao} />
          <LinhaDeInformacao
            icone="location_on"
            rotulo="Retirada"
            valor={rotuloDaRetirada(anuncio.retirada)}
          />
          {endereco !== null && (
            <LinhaDeInformacao icone="home" rotulo="Endereço" valor={endereco} />
          )}
          <LinhaDeInformacao
            icone="event"
            rotulo="Prazo"
            valor={rotuloDaDisponibilidade(anuncio.naListaAte)}
          />
          <LinhaDeInformacao
            icone="payments"
            rotulo="Pagamento"
            valor={rotuloDoPagamento(anuncio.pagamento, anuncio.precoCents)}
          />
          <LinhaDeInformacao
            icone="family_restroom"
            rotulo="Quem anuncia"
            valor={anuncio.meu ? "Você" : (anuncio.donoNome ?? "Alguém da cidade")}
          />
        </dl>

        <CuidadoComGolpe anuncio={anuncio} avisado={denunciaEnviada} avisar={abrirDenuncia} />
        {anuncio.meu && !encerrado && <ConviteDaFoto />}
      </div>

      <BarraAcao rotulo={anuncio.meu ? "Seu anúncio" : "Falar com quem anunciou"}>
        {anuncio.meu ? (
          <div className="flex w-full flex-wrap gap-2">
            <Botao icone="share" className="shrink grow" onClick={enviar}>
              Enviar
            </Botao>
            <Botao
              variante="tonal"
              icone="edit"
              className="shrink grow"
              carregando={ocupada !== null}
              onClick={() => setGerenciando(true)}
            >
              Gerenciar
            </Botao>
          </div>
        ) : (
          <Botao cheio icone="chat" carregando={pedindo} disabled={pedindo} onClick={interessar}>
            Tenho interesse
          </Botao>
        )}
      </BarraAcao>

      {anuncio.meu && (
        <FolhaGerenciarAnuncio
          aberta={gerenciando}
          onFechar={() => setGerenciando(false)}
          anuncio={anuncio}
          ocupada={ocupada !== null}
          editar={editar}
          executar={(acao) => {
            setGerenciando(false)
            executarSituacao(acao)
          }}
          excluir={() => {
            setGerenciando(false)
            setConfirmandoExclusao(true)
          }}
        />
      )}
      <Confirmacao
        aberta={confirmandoExclusao}
        alterar={setConfirmandoExclusao}
        titulo="Excluir este desapego?"
        detalhe="O anúncio e as fotos saem para todo mundo. Essa ação não pode ser desfeita."
        aceitar="Excluir"
        executar={excluir}
      />
      {nivelQueFalta !== null && (
        <FolhaFaltaUmPasso
          aberta={avisandoPasso}
          onFechar={() => setAvisandoPasso(false)}
          acao="conversar"
          nivel={nivelQueFalta}
          depois={caminhoComParametros("anuncio", { id: anuncio.id }) ?? LISTA_DE_DESAPEGOS}
        />
      )}
      {!anuncio.meu && (
        <FolhaDenunciar
          aberta={denunciando}
          onFechar={() => setDenunciando(false)}
          enviando={enviandoDenuncia}
          aoEnviar={denunciar}
          erro={erroDaDenuncia}
          limiteDaNota={NOTA_MAXIMA}
          enviado={denunciaEnviada}
          titulo="O que está errado?"
          descricao="Escolha o que mais combina. A gente confere."
          motivos={ROTULOS_DOS_MOTIVOS_DO_ANUNCIO}
        />
      )}
    </div>
  )
}

/**
 * O anúncio (`/anuncio/$id`): no computador a lista de desapegos fica ao lado;
 * no celular é tela cheia com Voltar. A origem guardada no histórico devolve a
 * lista com os filtros, e a rolagem é restaurada pela moldura das abas.
 */
export function Anuncio() {
  const parametros = useParams({ strict: false }) as { id?: string }
  const id = typeof parametros.id === "string" ? parametros.id : ""
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const consulta = useAnuncio(id)
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const rolagem = useRolagemGuardada(`anuncio:${id}`, localizacao.pathname)
  const estado = localizacao.state as { origem?: unknown; origemAtualizada?: unknown }
  const origem = estado.origem
  const atualizada = estado.origemAtualizada === true
  const [sumiuId, setSumiuId] = useState<string | null>(null)
  const voltar = () => {
    // Com a lista ao lado, Fechar/Esc sempre vão à lista da mesma seção.
    void voltarDaTela(router, origem, LISTA_DE_DESAPEGOS, atualizada || emColuna)
  }
  const entrar = () => {
    void navegar({ href: caminhoDeEntrada(localizacao.pathname, localizacao.searchStr) })
  }
  const tela = id === "" || sumiuId === id ? "indisponivel" : telaDaLeitura(consulta)

  const mostraDetalhe =
    tela === "dados" &&
    consulta.data !== undefined &&
    consulta.data.tipo !== "property" &&
    !anuncioEncerradoParaOutro(consulta.data)
  let conteudo = (
    <div className="mx-auto w-full max-w-2xl px-4 pt-2">
      <Esqueleto variante="foto" className="mb-4" />
      <Esqueleto variante="titulo" className="mb-2" />
      <Esqueleto variante="texto" />
    </div>
  )

  if (tela === "indisponivel") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Anúncio não encontrado"
        descricao="Ele pode ter saído do ar ou não estar mais disponível."
        acao="Ver desapegos"
        onAcao={voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "sem-permissao") {
    const acao = acaoDePermissao(consulta.error)
    conteudo = (
      <Estado
        tipo="sem-permissao"
        titulo="Não foi possível abrir este anúncio"
        descricao={mensagemDaFalha(consulta.error, "anuncio")}
        acao={acao === "entrar" ? TEXTOS.acoes.entrar : "Ver desapegos"}
        onAcao={acao === "entrar" ? entrar : voltar}
        className="mx-auto max-w-2xl"
      />
    )
  } else if (tela === "sem-conexao") {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
  } else if (tela === "erro") {
    conteudo = <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
  } else if (tela === "dados" && consulta.data !== undefined) {
    const anuncio = consulta.data
    if (anuncio.tipo === "property") {
      conteudo = (
        <Estado
          tipo="vazio"
          ilustracao="imoveis"
          titulo="Este anúncio é de imóvel"
          descricao="Os desapegos são só de itens. Imóveis ficam na parte de Moradia."
          acao="Ver desapegos"
          onAcao={voltar}
          className="mx-auto max-w-2xl"
        />
      )
    } else if (anuncioEncerradoParaOutro(anuncio)) {
      conteudo = (
        <Estado
          tipo="vazio"
          ilustracao="busca"
          titulo={tituloDoEncerrado(anuncio)}
          descricao={descricaoDoEncerrado(anuncio)}
          acao="Ver desapegos"
          onAcao={voltar}
          className="mx-auto max-w-2xl"
        />
      )
    } else {
      conteudo = (
        <>
          {consulta.isError && (
            <AvisoDeFalha
              texto={mensagemDaFalha(consulta.error, "anuncio")}
              tentar={() => void consulta.refetch()}
              className="px-4 pt-3"
            />
          )}
          <DetalheDoAnuncio
            key={anuncio.id}
            anuncio={anuncio}
            voltar={voltar}
            origem={origem}
            aoSairDoAr={() => setSumiuId(id)}
          />
        </>
      )
    }
  }

  return (
    <div className={emColuna ? "flex h-full min-h-0 gap-6 px-6 pt-4 pb-6" : "-mx-4 -mt-6 min-w-0"}>
      {emColuna && (
        <aside
          aria-label="Lista de desapegos"
          className={cn("flex min-h-0 min-w-0 flex-none flex-col", classeDaLista(disposicao))}
        >
          <Desapegos aoLado aoFechar={voltar} />
        </aside>
      )}
      <Lado aberto className="min-w-0">
        <div
          ref={rolagem.ref}
          onScroll={rolagem.onScroll}
          className={cn("min-w-0", emColuna && "min-h-0 flex-1 overflow-y-auto")}
        >
          {!mostraDetalhe && (
            <BarraVoltar
              icone={emColuna ? "close" : "arrow_back"}
              rotulo={emColuna ? "Fechar o anúncio" : "Voltar para os desapegos"}
              onVoltar={voltar}
            />
          )}
          {conteudo}
        </div>
      </Lado>
    </div>
  )
}
