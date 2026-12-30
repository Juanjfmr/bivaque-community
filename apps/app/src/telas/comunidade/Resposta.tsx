import { useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { editarResposta, excluirResposta, type RespostaDaConversa } from "@/lib/dados/perguntas"
import { haQuanto } from "@/lib/ha-quanto"
import {
  AreaDeTexto,
  Botao,
  Campo,
  CartaoResposta,
  Confirmacao,
  Etiqueta,
  Menu,
  useAvisos,
} from "@/src/ds"
import {
  acoesDoMenuDaResposta,
  nomeDoAutor,
  perfilDoAutor,
  rotuloDaAcao,
} from "@/src/perguntas/acoes"
import { chaveDeEnvio, criarGuardaDeEnvio, textoDepoisDoEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import { problemaDaResposta } from "@/src/perguntas/formulario"
import { marcarUtil } from "@/src/perguntas/util"
import { escopoDaConta } from "@/src/sessao/cache"
import { NegocioCitado } from "./NegocioCitado"

const ICONE_DA_ACAO = {
  editar: "edit",
  excluir: "delete",
  denunciar: "flag",
} as const

export function Resposta({
  perguntaId,
  resposta,
  resolveu,
  podeMarcar,
  marcando,
  aoMarcarResolvida,
  aoDenunciar,
  avisada,
  aoAbrirPerfil,
}: {
  perguntaId: string
  resposta: RespostaDaConversa
  resolveu: boolean
  podeMarcar: boolean
  marcando: boolean
  aoMarcarResolvida: () => void
  aoDenunciar: () => void
  avisada: boolean
  aoAbrirPerfil: (id: string) => void
}) {
  const cliente = useQueryClient()
  const escopo = escopoDaConta()
  const avisar = useAvisos()
  const guarda = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "resposta", perguntaId, resposta.id)),
  ).current
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(resposta.corpo)
  const [erro, setErro] = useState("")
  const [ocupacao, setOcupacao] = useState<"editar" | "excluir" | null>(null)
  const [confirmando, setConfirmando] = useState(false)

  if (resposta.removida) {
    return (
      <section
        aria-label="Resposta removida"
        className="rounded-folha bg-muted px-4 py-3 text-corpo-p text-muted-foreground"
      >
        Resposta removida pela moderação.
      </section>
    )
  }

  const acoes = acoesDoMenuDaResposta(resposta)
  const menu =
    acoes.length > 0 && !editando ? (
      <Menu
        rotulo="Opções da resposta"
        avisado={avisada}
        itens={acoes.map((acao) => ({
          icone: ICONE_DA_ACAO[acao],
          rotulo: rotuloDaAcao(acao, "resposta"),
          aoEscolher: () => {
            if (acao === "editar") {
              setTexto(resposta.corpo)
              setErro("")
              setEditando(true)
            } else if (acao === "excluir") setConfirmando(true)
            else aoDenunciar()
          },
        }))}
      />
    ) : undefined

  const recarregar = () => void cliente.invalidateQueries({ queryKey: ["perguntas", escopo] })

  const perfil = perfilDoAutor(resposta)
  const problema = problemaDaResposta(texto)
  const salvar = () => {
    if (problema !== null || guarda.ocupado()) return
    setErro("")
    setOcupacao("editar")
    void guarda
      .executar(() => editarResposta(perguntaId, resposta.id, texto.trim()))
      .then((resultado) => {
        setOcupacao(null)
        if (resultado.tipo === "enviado") {
          setEditando(false)
          recarregar()
          avisar({ texto: "Resposta atualizada." })
        } else if (resultado.tipo === "falha") {
          setTexto((atual) => textoDepoisDoEnvio(atual, resultado))
          setErro(mensagemDaFalha(resultado.falha, "editar"))
        }
      })
  }

  const excluir = () => {
    if (guarda.ocupado()) return
    setOcupacao("excluir")
    void guarda
      .executar(() => excluirResposta(perguntaId, resposta.id))
      .then((resultado) => {
        setOcupacao(null)
        if (resultado.tipo === "enviado") {
          recarregar()
          avisar({ texto: "Resposta excluída." })
        } else if (resultado.tipo === "falha") {
          avisar({ texto: mensagemDaFalha(resultado.falha, "excluir"), tipo: "erro" })
        }
      })
  }

  return (
    <div className="min-w-0">
      <CartaoResposta
        quem={nomeDoAutor(resposta.autor, resposta.propria)}
        onQuem={perfil === null ? undefined : () => aoAbrirPerfil(perfil)}
        ha={haQuanto(resposta.criadaEm)}
        txt={resposta.corpo}
        uteis={resposta.util.total}
        util={resposta.util.minha}
        {...(resposta.util.podeMarcar || resposta.util.minha
          ? {
              onUtil: () =>
                void marcarUtil({
                  cliente,
                  escopo,
                  perguntaId,
                  respostaId: resposta.id,
                  marcar: !resposta.util.minha,
                  avisar,
                }),
            }
          : {})}
        {...(resposta.propria ? { className: "bg-secondary/55" } : {})}
        menu={menu}
        citacao={
          resposta.negocio === null || editando ? undefined : (
            <NegocioCitado negocio={resposta.negocio} />
          )
        }
      >
        {editando ? (
          <div className="mt-2 grid gap-3">
            <Campo
              id={`resposta-editar-${resposta.id}`}
              rotulo="Sua resposta"
              ajuda="De 5 a 2000 caracteres."
              erro={erro !== "" ? erro : (problema ?? undefined)}
              contador={texto !== "" ? `${texto.length}/2000` : undefined}
            >
              <AreaDeTexto
                value={texto}
                maxLength={2000}
                onChange={(ev) => setTexto(ev.target.value)}
                className="min-h-20"
              />
            </Campo>
            <div className="flex flex-wrap justify-end gap-2">
              <Botao variante="texto" onClick={() => setEditando(false)}>
                Cancelar
              </Botao>
              <Botao
                carregando={ocupacao === "editar"}
                disabled={problema !== null || texto.trim() === ""}
                onClick={salvar}
              >
                Salvar alterações
              </Botao>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-1 empty:hidden">
            {resolveu && (
              <Etiqueta tom="sucesso" icone="check_circle">
                Resolveu a pergunta
              </Etiqueta>
            )}
            {resposta.editada && (
              <span className="text-legenda text-muted-foreground">Editada</span>
            )}
            {podeMarcar && (
              <Botao
                variante="tonal"
                tamanho="p"
                icone="done_all"
                carregando={marcando}
                onClick={aoMarcarResolvida}
              >
                Esta resposta resolveu
              </Botao>
            )}
          </div>
        )}
      </CartaoResposta>
      <Confirmacao
        aberta={confirmando}
        alterar={setConfirmando}
        titulo="Excluir sua resposta?"
        detalhe="Ela sai da conversa para todo mundo. Se ela resolvia a pergunta, a pergunta reabre."
        aceitar="Excluir"
        executar={excluir}
      />
    </div>
  )
}
