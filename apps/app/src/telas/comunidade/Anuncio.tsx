import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { enviarDenuncia } from "@/lib/dados/denuncias"
import { type AnuncioDetalhado, abrirInteresse, mudarSituacao } from "@/lib/dados/mercado"
import { caminhoDaConversa } from "@/src/conversas/navegacao"
import {
  type AcaoDoSituacao,
  acoesDoDono,
  anuncioEncerradoParaOutro,
  descricaoDoEncerrado,
  enderecoDoDetalhe,
  rotuloDaAcaoDeVenda,
  rotuloDaRetirada,
  rotuloDaSituacao,
  rotuloDoPreco,
  textoDaAcaoConcluida,
  tituloDoEncerrado,
} from "@/src/desapegos/anuncio"
import { rotuloDaCategoria, rotuloDaCondicao } from "@/src/desapegos/catalogo"
import { chaveDoAnuncio, useAnuncio } from "@/src/desapegos/consulta"
import { mostraInteresse } from "@/src/desapegos/conversa"
import { rotuloDaDisponibilidade } from "@/src/desapegos/datas"
import {
  DENUNCIA_ENVIADA,
  falhaDaDenuncia,
  motivoDaDenunciaDoAnuncio,
  NOTA_MAXIMA,
} from "@/src/desapegos/denuncia"
import { acaoDePermissao, mensagemDaFalha, telaDaLeitura } from "@/src/desapegos/estado"
import { abrirEdicaoDoAnuncio, LISTA_DE_DESAPEGOS, voltarDaTela } from "@/src/desapegos/navegacao"
import { atualizarSituacaoNoCache } from "@/src/desapegos/situacao"
import { useAlternarSalvoDoAnuncio } from "@/src/desapegos/useSalvar"
import {
  Botao,
  BotaoIcone,
  BotaoSalvar,
  classeDaLista,
  Esqueleto,
  Estado,
  Etiqueta,
  FotoDesapego,
  Icon,
  Lado,
  type NomeIcone,
  TEXTOS,
  useAvisos,
  useDisposicao,
  useRolagemGuardada,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { consumirLinhaPorSeta } from "@/src/navegacao/teclado"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { FolhaDenunciar } from "@/src/telas/FolhaDeDenuncia"
import { Desapegos } from "./Desapegos"
import { AvisoDeFalha, SemConexao } from "./Estados"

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
    <div className="flex flex-wrap items-start gap-x-3 gap-y-1 py-3">
      <Icon name={icone} className="mt-0.5 text-titulo-3 text-primary" />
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
  const [ocupada, setOcupada] = useState<AcaoDoSituacao | null>(null)
  const [pedindo, setPedindo] = useState(false)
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
  const acoes = acoesDoDono(anuncio.status)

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
          void cliente.invalidateQueries({ queryKey: ["desapegos", escopo] })
          avisar({ texto: textoDaAcaoConcluida(acao, anuncio.precoCents) })
        } else if (resultado.tipo === "falha") {
          avisar({ texto: mensagemDaFalha(resultado.falha, "situacao"), tipo: "erro" })
        }
      })
  }

  const interessar = () => {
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
    <div ref={caixa} className="mx-auto grid max-w-2xl gap-4 px-4 pt-2 pb-10">
      <div className="flex items-center justify-between gap-2">
        <BotaoIcone
          icone={emColuna ? "close" : "arrow_back"}
          rotulo={emColuna ? "Fechar o anúncio" : "Voltar para os desapegos"}
          onClick={voltar}
        />
        <BotaoSalvar
          salvo={anuncio.salvo}
          aoAlternar={() => alternarSalvo(anuncio.id, anuncio.salvo)}
        />
      </div>

      <div className="overflow-hidden rounded-folha bg-card">
        <span className="block aspect-4/3 w-full">
          <FotoDesapego fotos={fotos} titulo={anuncio.titulo} />
        </span>
      </div>

      <section aria-label="Resumo do anúncio" className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <b className="num disp text-titulo-1">{rotuloDoPreco(anuncio.precoCents)}</b>
          {situacao !== null && <Etiqueta tom="primaria">{situacao}</Etiqueta>}
        </div>
        <h1 className="disp text-titulo-2 leading-8 wrap-break-word outline-hidden">
          {anuncio.titulo}
        </h1>
        <p className="text-corpo-p text-muted-foreground">
          {[anuncio.bairro, anuncio.cidade]
            .filter((parte): parte is string => parte !== null && parte !== "")
            .join(" · ")}
        </p>
      </section>

      {anuncio.descricao !== null && anuncio.descricao.trim() !== "" && (
        <p className="max-w-[62ch] text-corpo leading-6 whitespace-pre-wrap wrap-break-word">
          {anuncio.descricao}
        </p>
      )}

      <dl className="divide-y divide-linha rounded-folha bg-card px-4">
        <LinhaDeInformacao icone="verified" rotulo="Condição" valor={condicao} />
        <LinhaDeInformacao
          icone="handshake"
          rotulo="Retirada"
          valor={rotuloDaRetirada(anuncio.retirada)}
        />
        <LinhaDeInformacao
          icone="event"
          rotulo="Disponível até"
          valor={rotuloDaDisponibilidade(anuncio.disponivelAte)}
        />
        {endereco !== null && (
          <LinhaDeInformacao icone="location_on" rotulo="Endereço" valor={endereco} />
        )}
        {categoria !== null && (
          <LinhaDeInformacao icone="sell" rotulo="Categoria" valor={categoria} />
        )}
      </dl>

      {anuncio.meu ? (
        <section aria-label="Seu anúncio" className="grid gap-2 border-t border-linha pt-4">
          <h2 className="disp text-titulo-3">Seu anúncio</h2>
          <p className="text-corpo-p text-muted-foreground">
            {anuncio.status === "active"
              ? "Anúncio ativo na cidade."
              : (situacao ?? "Sem situação.")}
          </p>
          <Botao variante="tonal" cheio icone="edit" onClick={editar}>
            Editar anúncio
          </Botao>
          {acoes.includes("pause") && (
            <Botao
              variante="tonal"
              cheio
              icone="schedule"
              carregando={ocupada === "pause"}
              disabled={ocupada !== null}
              onClick={() => executarSituacao("pause")}
            >
              Pausar anúncio
            </Botao>
          )}
          {acoes.includes("reactivate") && (
            <Botao
              cheio
              icone="play_arrow"
              carregando={ocupada === "reactivate"}
              disabled={ocupada !== null}
              onClick={() => executarSituacao("reactivate")}
            >
              Reativar anúncio
            </Botao>
          )}
          {acoes.includes("sell") && (
            <Botao
              variante="tonal"
              cheio
              icone="check_circle"
              carregando={ocupada === "sell"}
              disabled={ocupada !== null}
              onClick={() => executarSituacao("sell")}
            >
              {rotuloDaAcaoDeVenda(anuncio)}
            </Botao>
          )}
        </section>
      ) : mostraInteresse(anuncio.meu) ? (
        <section
          aria-label="Falar com quem anunciou"
          className="grid gap-2 border-t border-linha pt-4"
        >
          <Botao cheio icone="chat" carregando={pedindo} disabled={pedindo} onClick={interessar}>
            Tenho interesse
          </Botao>
          <p className="text-corpo-p text-muted-foreground">A conversa fica no Bivaque.</p>
        </section>
      ) : null}

      {!anuncio.meu && (
        <div className="border-t border-linha pt-4">
          {denunciaEnviada ? (
            <p className="text-corpo-p text-muted-foreground">{DENUNCIA_ENVIADA}</p>
          ) : (
            <Botao variante="texto" tamanho="p" icone="flag" onClick={abrirDenuncia}>
              Denunciar anúncio
            </Botao>
          )}
        </div>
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
    <div className={emColuna ? "flex h-full min-h-0 gap-6 px-6 pt-4 pb-6" : "-mx-4 min-w-0"}>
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
          {conteudo}
        </div>
      </Lado>
    </div>
  )
}
