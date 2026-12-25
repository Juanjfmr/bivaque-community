import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import {
  denunciarPergunta,
  excluirPergunta,
  mudarResolucao,
  type PerguntaDaConversa,
} from "@/lib/dados/perguntas"
import { horaDaCaixa } from "@/lib/texto"
import { Botao, BotaoNome, Confirmacao, Etiqueta, Menu, useAvisos } from "@/src/ds"
import { LinkDeTexto } from "@/src/ds/componentes/LinkDeTexto"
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
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import { aposExcluirPergunta } from "@/src/perguntas/navegacao"
import { abrirPerfil, caminhoDaPergunta } from "@/src/perguntas/perfil"
import { useAlternarSalvaPergunta } from "@/src/perguntas/useSalvar"
import { escopoDaConta } from "@/src/sessao/cache"
import { FolhaDenunciar } from "@/src/telas/FolhaDeDenuncia"
import { BotaoContatosDoResumo } from "./BotaoContatosDoResumo"
import { BotaoSalvarDaPergunta } from "./BotaoSalvarDaPergunta"
import { ComporResposta } from "./ComporResposta"
import { FolhaEditarPergunta } from "./FolhasDaPergunta"
import { Resposta } from "./Resposta"

const ICONE_DA_ACAO = {
  editar: "edit",
  excluir: "delete",
  denunciar: "flag",
} as const

type Ocupacao = "resolver" | "excluir" | "denunciar" | null

/** A conversa da pergunta: o texto, as respostas, a resolução e o que é da pessoa. */
export function Conversa({ dados, origem }: { dados: PerguntaDaConversa; origem: unknown }) {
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
  const alternarSalva = useAlternarSalvaPergunta()

  const recarregar = () => void cliente.invalidateQueries({ queryKey: ["perguntas", escopo] })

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

  const quando = `${horaDaCaixa(pergunta.criadaEm)}${pergunta.editada ? " · Editada" : ""}`
  const acoes = acoesDoMenuDaPergunta(pergunta)
  const perfil = perfilDoAutor(pergunta)
  const irAoPerfil = (id: string) =>
    void abrirPerfil({
      navegar: (opcoes) => router.navigate(opcoes),
      id,
      origem: caminhoDaPergunta(pergunta.id),
    })
  const resolvendo = ocupacao === "resolver"

  return (
    <div className="min-w-0 pb-4">
      <div className="px-4 pt-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {pergunta.assunto !== "" && (
                <span className="text-corpo-p font-semibold text-primary">{pergunta.assunto}</span>
              )}
              {pergunta.resolvida && (
                <Etiqueta tom="sucesso" icone="check_circle">
                  Resolvida
                </Etiqueta>
              )}
              {pergunta.grupo !== null && (
                <Etiqueta tom="primaria" icone="group">
                  No grupo {pergunta.grupo.nome}
                </Etiqueta>
              )}
            </div>
            <h1 className="disp mt-1 text-titulo-2 leading-8 wrap-break-word outline-hidden">
              {pergunta.titulo}
            </h1>
            {pergunta.corpo !== "" && (
              <p className="mt-2 max-w-[62ch] text-corpo leading-6 whitespace-pre-wrap wrap-break-word">
                {pergunta.corpo}
              </p>
            )}
            {perfil === null ? (
              <p className="mt-2 text-rotulo text-muted-foreground">
                {nomeDoAutor(pergunta.autor, pergunta.propria)} · {quando}
              </p>
            ) : (
              <p className="flex flex-wrap items-center gap-x-2 text-rotulo text-muted-foreground">
                <BotaoNome nome={pergunta.autor} onClick={() => irAoPerfil(perfil)} />
                <span>{quando}</span>
              </p>
            )}
          </div>
          <div className="flex flex-none items-center gap-1">
            <BotaoSalvarDaPergunta
              titulo={pergunta.titulo}
              salva={pergunta.salva}
              salvando={alternarSalva.salvando(pergunta.id)}
              aoAlternar={() => alternarSalva.alternar(pergunta.id, pergunta.salva)}
            />
            {acoes.length > 0 && (
              <Menu
                rotulo="Opções da pergunta"
                avisado={avisadas.has("pergunta")}
                itens={acoes.map((acao) => ({
                  icone: ICONE_DA_ACAO[acao],
                  rotulo: rotuloDaAcao(acao, "pergunta"),
                  aoEscolher: () => {
                    if (acao === "editar") setEditando(true)
                    else if (acao === "excluir") setConfirmandoExclusao(true)
                    else setDenunciando({})
                  },
                }))}
              />
            )}
          </div>
        </div>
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

      {podeReabrir(pergunta) && (
        <div className="px-4 pt-3">
          <Botao
            variante="tonal"
            icone="undo"
            carregando={resolvendo}
            onClick={() => resolver("reabrir")}
          >
            Reabrir pergunta
          </Botao>
        </div>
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
          {podeResolverSemResposta(pergunta) && (
            <div className="px-4 pt-3">
              <Botao
                variante="texto"
                icone="done_all"
                carregando={resolvendo}
                onClick={() => resolver("resolver")}
              >
                Resolvi sem resposta
              </Botao>
            </div>
          )}
        </>
      ) : (
        <div className="px-4 pt-6">
          <h2 className="disp text-titulo-3 font-semibold">Ninguém respondeu ainda</h2>
          {pergunta.propria && (
            <p className="mt-1 text-corpo text-muted-foreground">
              Sua pergunta está publicada para as famílias da cidade.
            </p>
          )}
          {podeResolverSemResposta(pergunta) && (
            <div className="pt-3">
              <Botao
                variante="texto"
                icone="done_all"
                carregando={resolvendo}
                onClick={() => resolver("resolver")}
              >
                Resolvi sem resposta
              </Botao>
            </div>
          )}
        </div>
      )}

      <ComporResposta perguntaId={pergunta.id} />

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
