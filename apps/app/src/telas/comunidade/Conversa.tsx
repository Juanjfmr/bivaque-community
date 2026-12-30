import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import {
  denunciarPergunta,
  excluirPergunta,
  mudarResolucao,
  type PerguntaDaConversa,
} from "@/lib/dados/perguntas"
import { haQuanto } from "@/lib/ha-quanto"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import {
  BarraVoltar,
  Botao,
  BotaoNome,
  Confirmacao,
  Etiqueta,
  Icon,
  type ItemMenu,
  Menu,
  NumeroAnimado,
  Pedido,
  useAvisos,
  usePassou,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { LinkDeTexto } from "@/src/ds/componentes/LinkDeTexto"
import { compartilharTexto, textoComLink } from "@/src/navegacao/compartilhar"
import {
  acoesDoMenuDaPergunta,
  motivoDaDenuncia,
  nomeDoAutor,
  perfilDoAutor,
  podeMarcarResolvida,
  podeReabrir,
  podeResolverSemResposta,
  rotuloDaAcao,
} from "@/src/perguntas/acoes"
import { relerPerguntas } from "@/src/perguntas/consulta"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import { aposExcluirPergunta, consumirJaIndicando } from "@/src/perguntas/navegacao"
import { useNegocioEscolhido } from "@/src/perguntas/negocioDaResposta"
import { abrirPerfil, caminhoDaPergunta } from "@/src/perguntas/perfil"
import { useAlternarSalvaPergunta } from "@/src/perguntas/useSalvar"
import { escopoDaConta } from "@/src/sessao/cache"
import { FolhaDenunciar } from "@/src/telas/FolhaDeDenuncia"
import { dispensar, foiDispensado } from "@/src/voce/dispensados"
import { BotaoContatosDoResumo } from "./BotaoContatosDoResumo"
import { BotaoSeguir } from "./BotaoSeguir"
import { ComporResposta } from "./ComporResposta"
import { FolhaEditarPergunta } from "./FolhasDaPergunta"
import { Resposta } from "./Resposta"
import { SemResposta } from "./SemResposta"

// Só quem vai indicar baixa a lista de negócios.
const FolhaEscolherNegocio = lazy(() =>
  import("./FolhaEscolherNegocio").then((modulo) => ({ default: modulo.FolhaEscolherNegocio })),
)

const ICONE_DA_ACAO = {
  editar: "edit",
  excluir: "delete",
  denunciar: "flag",
} as const

type Ocupacao = "resolver" | "excluir" | "denunciar" | null

/** A conversa da pergunta: o texto, as respostas, a resolução e o que é da pessoa. */
export function Conversa({
  dados,
  origem,
  voltar,
  emColuna,
}: {
  dados: PerguntaDaConversa
  origem: unknown
  voltar: () => void
  /** a lista está ao lado: a barra fecha em vez de voltar */
  emColuna: boolean
}) {
  const pergunta = dados.pergunta
  const respostas = dados.respostas
  const cliente = useQueryClient()
  const router = useRouter()
  const escopo = escopoDaConta()
  const avisar = useAvisos()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "pergunta", pergunta.id))).current
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])
  const [ocupacao, setOcupacao] = useState<Ocupacao>(null)
  const [editando, setEditando] = useState(false)
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false)
  const [denunciando, setDenunciando] = useState<Readonly<{ respostaId?: string }> | null>(null)
  const [avisadas, setAvisadas] = useState<ReadonlySet<string>>(new Set())
  const [aindaNao, setAindaNao] = useState(() => foiDispensado(escopo, pergunta.id))
  const [fimDoTitulo, rolado] = usePassou(true)
  const fim = useRef<HTMLDivElement>(null)
  const alternarSalva = useAlternarSalvaPergunta()
  const [negocio, escolherNegocio] = useNegocioEscolhido(pergunta.id)
  const [indicando, setIndicando] = useState(false)
  const [folhaPedida, setFolhaPedida] = useState(false)
  const indicar = () => {
    setFolhaPedida(true)
    setIndicando(true)
  }
  useEffect(() => {
    if (!consumirJaIndicando(pergunta.id)) return
    setFolhaPedida(true)
    setIndicando(true)
  }, [pergunta.id])
  const textoDaPergunta = `${pergunta.titulo} ${pergunta.corpo}`

  const recarregar = () => void relerPerguntas(cliente, escopo)

  const resolver = (acao: "resolver" | "reabrir" | "marcar", respostaId?: string) => {
    if (guarda.ocupado()) return
    setOcupacao("resolver")
    void guarda
      .executar(() => mudarResolucao(pergunta.id, acao, respostaId))
      .then((resultado) => {
        setOcupacao(null)
        if (resultado.tipo === "enviado") {
          recarregar()
          avisar({
            texto: acao === "reabrir" ? "Pergunta reaberta." : "Pergunta marcada como resolvida.",
            ...(acao === "reabrir" ? {} : { desfazer: () => resolver("reabrir") }),
          })
        } else if (resultado.tipo === "falha") {
          avisar({ texto: mensagemDaFalha(resultado.falha, "resolver"), tipo: "erro" })
        }
      })
  }

  const excluir = () => {
    if (guarda.ocupado()) return
    setOcupacao("excluir")
    void guarda
      .executar(() => excluirPergunta(pergunta.id))
      .then((resultado) => {
        setOcupacao(null)
        if (resultado.tipo === "enviado") {
          avisar({ texto: "Pergunta excluída." })
          void aposExcluirPergunta({
            router,
            cliente,
            escopo,
            perguntaId: pergunta.id,
            origem,
            aindaNaTela: montado.current,
          })
        } else if (resultado.tipo === "falha") {
          avisar({ texto: mensagemDaFalha(resultado.falha, "excluir"), tipo: "erro" })
        }
      })
  }

  const denunciar = (relato: { motivo: string; nota: string }) => {
    if (denunciando === null || guarda.ocupado()) return
    const alvo = {
      motivo: motivoDaDenuncia(relato.motivo),
      explicacao: relato.nota,
      ...(denunciando.respostaId !== undefined ? { respostaId: denunciando.respostaId } : {}),
    }
    const chave = denunciando.respostaId ?? "pergunta"
    setOcupacao("denunciar")
    void guarda
      .executar(() => denunciarPergunta(pergunta.id, alvo))
      .then((resultado) => {
        setOcupacao(null)
        if (resultado.tipo === "enviado") {
          setAvisadas((atuais) => new Set([...atuais, chave]))
          setDenunciando(null)
          avisar({ texto: "Aviso enviado para a moderação." })
        } else if (resultado.tipo === "falha") {
          avisar({ texto: mensagemDaFalha(resultado.falha, "denunciar"), tipo: "erro" })
        }
      })
  }

  const quando = `${haQuanto(pergunta.criadaEm)}${pergunta.editada ? " · Editada" : ""}`
  const seguidores = pergunta.seguem > 0 && (
    <>
      {" "}
      · <NumeroAnimado valor={pergunta.seguem} className="align-bottom" />{" "}
      {pergunta.seguem === 1 ? "segue" : "seguem"}
    </>
  )
  const perfil = perfilDoAutor(pergunta)
  const irAoPerfil = (id: string) =>
    void abrirPerfil({
      navegar: (opcoes) => router.navigate(opcoes),
      id,
      origem: caminhoDaPergunta(pergunta.id),
    })
  const enviarParaAlguem = () => {
    const caminho = caminhoComParametros("pergunta", { id: pergunta.id })
    if (caminho === null) return
    void compartilharTexto(pergunta.titulo, textoComLink(pergunta.titulo, caminho), avisar)
  }

  const resolvendo = ocupacao === "resolver"
  const deOutros = respostas.some((resposta) => !resposta.propria && !resposta.removida)
  const itens: ItemMenu[] = [
    { icone: "share", rotulo: "Compartilhar", aoEscolher: enviarParaAlguem },
    ...(podeReabrir(pergunta)
      ? [
          {
            icone: "undo" as const,
            rotulo: "Reabrir pergunta",
            desativado: resolvendo,
            aoEscolher: () => resolver("reabrir"),
          },
        ]
      : []),
    ...(podeResolverSemResposta(pergunta)
      ? [
          {
            icone: "done_all" as const,
            rotulo: "Marcar como resolvida",
            desativado: resolvendo,
            aoEscolher: () => resolver("resolver"),
          },
        ]
      : []),
    ...acoesDoMenuDaPergunta(pergunta).map((acao) => ({
      icone: ICONE_DA_ACAO[acao],
      rotulo: rotuloDaAcao(acao, "pergunta"),
      aoEscolher: () => {
        if (acao === "editar") setEditando(true)
        else if (acao === "excluir") setConfirmandoExclusao(true)
        else setDenunciando({})
      },
    })),
  ]

  return (
    <div className={cn("flex min-w-0 flex-col", emColuna ? "min-h-full" : "min-h-dvh")}>
      <BarraVoltar
        titulo={pergunta.titulo}
        rolado={rolado}
        icone={emColuna ? "close" : "arrow_back"}
        rotulo={emColuna ? "Fechar a pergunta" : "Voltar para as perguntas"}
        onVoltar={voltar}
        direita={
          <>
            {/* quem perguntou já recebe as respostas; o salvo antigo continua dando para tirar */}
            {(!pergunta.propria || pergunta.salva) && (
              <BotaoSeguir
                titulo={pergunta.titulo}
                seguindo={pergunta.salva}
                salvando={alternarSalva.salvando(pergunta.id)}
                aoAlternar={() => alternarSalva.alternar(pergunta.id, pergunta.salva)}
              />
            )}
            <Menu rotulo="Opções da pergunta" avisado={avisadas.has("pergunta")} itens={itens} />
          </>
        }
      />
      <div className="px-4">
        <p className="flex flex-wrap items-center gap-2 text-corpo-p font-semibold text-primary empty:hidden">
          {[pergunta.assunto, pergunta.resolvida ? "Resolvida" : ""].filter(Boolean).join(" · ")}
          {pergunta.grupo !== null && (
            <Etiqueta tom="primaria" icone="group">
              No grupo {pergunta.grupo.nome}
            </Etiqueta>
          )}
        </p>
        <h1 className="disp mt-1 text-titulo-2 leading-8 wrap-break-word outline-hidden">
          {pergunta.titulo}
        </h1>
        <span ref={fimDoTitulo} aria-hidden="true" className="block h-px" />
        {pergunta.corpo !== "" && (
          <p className="mt-2 max-w-[62ch] text-corpo leading-6 whitespace-pre-wrap wrap-break-word">
            {pergunta.corpo}
          </p>
        )}
        {perfil === null ? (
          <p className="mt-2 text-rotulo text-muted-foreground">
            {nomeDoAutor(pergunta.autor, pergunta.propria)} · {quando}
            {seguidores}
          </p>
        ) : (
          <p className="flex flex-wrap items-center gap-x-2 text-rotulo text-muted-foreground">
            <BotaoNome nome={pergunta.autor} onClick={() => irAoPerfil(perfil)} />
            <span>
              {quando}
              {seguidores}
            </span>
          </p>
        )}
        {pergunta.propria && (
          <Botao
            variante="tonal"
            icone="edit"
            className="mt-2"
            onClick={() =>
              void router.navigate({ href: "/voce?opcao=contribuicoes&aba=perguntas" })
            }
          >
            Gerenciar pergunta
          </Botao>
        )}
      </div>

      {dados.resumo && (
        <section aria-labelledby="resumo-do-bivaque" className="px-4 pt-4">
          <div className="rounded-folha bg-muted px-4 py-3">
            <h2 id="resumo-do-bivaque" className="text-corpo-p font-semibold text-primary">
              Resumo do Bivaque
            </h2>
            <p className="mt-1 max-w-[62ch] text-corpo leading-6 whitespace-pre-wrap wrap-anywhere">
              {dados.resumo}
            </p>
            {dados.resumoFonte && (
              <LinkDeTexto href={dados.resumoFonte.url} target="_blank" rel="noopener noreferrer">
                Fonte: {dados.resumoFonte.nome}
              </LinkDeTexto>
            )}
            {dados.resumoNegocios && <BotaoContatosDoResumo {...dados.resumoNegocios} />}
          </div>
        </section>
      )}

      {respostas.length > 0 ? (
        <>
          <h2 className="px-4 pt-6 pb-2 text-corpo-p font-semibold text-muted-foreground">
            {respostas.length === 1 ? "1 resposta" : `${respostas.length} respostas`}
          </h2>
          <div className="flex flex-col gap-3 px-4">
            {respostas.map((resposta) => (
              <Resposta
                key={resposta.id}
                perguntaId={pergunta.id}
                resposta={resposta}
                resolveu={pergunta.resolvidaPorResposta === resposta.id}
                podeMarcar={podeMarcarResolvida(pergunta, resposta)}
                marcando={resolvendo}
                aoMarcarResolvida={() => resolver("marcar", resposta.id)}
                aoDenunciar={() => setDenunciando({ respostaId: resposta.id })}
                avisada={avisadas.has(resposta.id)}
                aoAbrirPerfil={irAoPerfil}
              />
            ))}
          </div>
          {pergunta.propria && pergunta.resolvida && (
            <p className="flex items-center gap-2 px-4 pt-6 text-corpo font-semibold text-primary">
              <Icon name="check_circle" fill />
              <span>Resolvida</span>
            </p>
          )}
          <Pedido
            visivel={podeResolverSemResposta(pergunta) && deOutros && !aindaNao}
            className="mx-4 mt-6"
            icone="done_all"
            titulo="Alguma resposta resolveu?"
            texto="Quem tiver a mesma dúvida vai achar a solução mais rápido."
            acao="Resolveu"
            depois="Ainda não"
            onAcao={() => resolver("resolver")}
            onDepois={() => {
              dispensar(escopo, pergunta.id)
              setAindaNao(true)
            }}
          />
        </>
      ) : (
        <SemResposta
          propria={pergunta.propria}
          cidade={pergunta.cidade}
          texto={textoDaPergunta}
          seguem={pergunta.seguem}
          escolhido={negocio}
          aoEscolher={escolherNegocio}
          enviar={enviarParaAlguem}
        />
      )}

      <div ref={fim} className="min-h-5 flex-1" />
      <ComporResposta
        perguntaId={pergunta.id}
        negocio={negocio}
        aoMudarNegocio={escolherNegocio}
        aoIndicar={indicar}
        aoEnviar={() => {
          const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches
          // Dois quadros: a resposta nova entra na lista antes de a tela descer até ela.
          requestAnimationFrame(() =>
            requestAnimationFrame(() =>
              fim.current?.scrollIntoView({ behavior: calmo ? "auto" : "smooth" }),
            ),
          )
        }}
      />

      {folhaPedida && (
        <Suspense fallback={null}>
          <FolhaEscolherNegocio
            aberta={indicando}
            onFechar={() => setIndicando(false)}
            titulo={pergunta.titulo}
            texto={textoDaPergunta}
            aoEscolher={escolherNegocio}
          />
        </Suspense>
      )}
      <FolhaEditarPergunta
        aberta={editando}
        onFechar={() => setEditando(false)}
        pergunta={pergunta}
        aoSalvar={() => {
          setEditando(false)
          recarregar()
          avisar({ texto: "Pergunta atualizada." })
        }}
      />
      <FolhaDenunciar
        aberta={denunciando !== null}
        onFechar={() => setDenunciando(null)}
        enviando={ocupacao === "denunciar"}
        aoEnviar={denunciar}
      />
      <Confirmacao
        aberta={confirmandoExclusao}
        alterar={setConfirmandoExclusao}
        titulo="Excluir sua pergunta?"
        detalhe="A conversa inteira sai com ela, para todo mundo. Essa ação não pode ser desfeita."
        aceitar="Excluir"
        executar={excluir}
      />
    </div>
  )
}
