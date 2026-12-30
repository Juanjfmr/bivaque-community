import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import {
  buscarPergunta,
  excluirPergunta,
  mudarResolucao,
  type PerguntaDaConversa,
  type PerguntaDaLista,
} from "@/lib/dados/perguntas"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { Botao, Confirmacao, contar, Estado, Etiqueta, useAvisos } from "@/src/ds"
import { chaveDaPergunta, relerPerguntas } from "@/src/perguntas/consulta"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { type AcaoQueFalha, mensagemDaFalha } from "@/src/perguntas/estado"
import { escopoDaConta } from "@/src/sessao/cache"
import { FolhaEditarPergunta } from "@/src/telas/comunidade/FolhasDaPergunta"
import { perguntasDasMinhas, type useMinhasPerguntas } from "@/src/voce/consulta"
import { CartaoDaContribuicao } from "./CartaoDaContribuicao"
import { LeituraDaLista, VerMais } from "./Estados"

function CartaoDaPergunta({ pergunta }: { pergunta: PerguntaDaLista }) {
  const navegar = useNavigate()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const escopo = escopoDaConta()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "pergunta", pergunta.id))).current
  const montado = useRef(true)
  const [ocupado, setOcupado] = useState<AcaoQueFalha | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [editando, setEditando] = useState<PerguntaDaConversa["pergunta"] | null>(null)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const executar = async <T,>(acao: AcaoQueFalha, tarefa: () => Promise<T>) => {
    if (guarda.ocupado()) return undefined
    setOcupado(acao)
    const resultado = await guarda.executar(tarefa)
    if (montado.current) setOcupado(null)
    if (resultado.tipo === "falha") {
      avisar({ texto: mensagemDaFalha(resultado.falha, acao), tipo: "erro" })
    }
    return resultado.tipo === "enviado" ? { valor: resultado.valor } : undefined
  }

  const mudar = async (acao: "resolver" | "reabrir") => {
    const feito = await executar("resolver", () => mudarResolucao(pergunta.id, acao))
    if (feito === undefined) return
    void relerPerguntas(cliente, escopo)
    avisar({
      texto: acao === "reabrir" ? "Pergunta reaberta." : "Pergunta marcada como resolvida.",
      desfazer: () => void mudar(acao === "reabrir" ? "resolver" : "reabrir"),
    })
  }

  const editar = async () => {
    // A lista não traz os detalhes; sem eles, salvar apagaria o texto.
    const lida = await executar("editar", () => buscarPergunta(pergunta.id))
    if (lida !== undefined && montado.current) setEditando(lida.valor.pergunta)
  }

  const excluir = async () => {
    const feito = await executar("excluir", () => excluirPergunta(pergunta.id))
    if (feito === undefined) return
    cliente.removeQueries({ queryKey: chaveDaPergunta(escopo, pergunta.id) })
    void relerPerguntas(cliente, escopo)
    avisar({ texto: "Pergunta excluída." })
  }

  return (
    <CartaoDaContribuicao
      etiqueta={
        <Etiqueta
          tom={pergunta.resolvida ? "sucesso" : "primaria"}
          icone={pergunta.resolvida ? "check_circle" : undefined}
        >
          {pergunta.resolvida ? "Resolvida" : pergunta.assunto || "Aberta"}
        </Etiqueta>
      }
      titulo={pergunta.titulo}
      aoAbrir={() => {
        const caminho = caminhoComParametros("pergunta", { id: pergunta.id })
        if (caminho !== null) void navegar({ href: caminho })
      }}
      detalhe={
        pergunta.respostas === 0
          ? "Sem resposta ainda"
          : contar(pergunta.respostas, "resposta", "respostas")
      }
    >
      <div className="flex flex-wrap gap-2">
        <Botao
          variante="tonal"
          tamanho="p"
          icone={pergunta.resolvida ? "undo" : "check_circle"}
          carregando={ocupado === "resolver"}
          disabled={ocupado !== null}
          onClick={() => void mudar(pergunta.resolvida ? "reabrir" : "resolver")}
        >
          {pergunta.resolvida ? "Reabrir" : "Marcar como resolvida"}
        </Botao>
        <Botao
          variante="tonal"
          tamanho="p"
          icone="edit"
          carregando={ocupado === "editar"}
          disabled={ocupado !== null}
          onClick={() => void editar()}
        >
          Editar
        </Botao>
        <Botao
          variante="texto"
          tamanho="p"
          icone="delete"
          className="text-fechado"
          carregando={ocupado === "excluir"}
          disabled={ocupado !== null}
          onClick={() => setConfirmando(true)}
        >
          Excluir
        </Botao>
      </div>
      <Confirmacao
        aberta={confirmando}
        alterar={setConfirmando}
        titulo="Excluir sua pergunta?"
        detalhe="A conversa inteira sai com ela, para todo mundo. Essa ação não pode ser desfeita."
        aceitar="Excluir"
        executar={() => void excluir()}
      />
      {editando !== null && (
        <FolhaEditarPergunta
          aberta
          onFechar={() => setEditando(null)}
          pergunta={editando}
          aoSalvar={() => {
            setEditando(null)
            void relerPerguntas(cliente, escopo)
            avisar({ texto: "Pergunta atualizada." })
          }}
        />
      )}
    </CartaoDaContribuicao>
  )
}

export function MinhasPerguntas({ consulta }: { consulta: ReturnType<typeof useMinhasPerguntas> }) {
  const navegar = useNavigate()
  const itens = consulta.data === undefined ? [] : perguntasDasMinhas(consulta.data.pages)
  return (
    <LeituraDaLista
      consulta={consulta}
      acao="contribuicoes"
      semPermissao="Não foi possível carregar suas perguntas"
      semDados="Suas perguntas não carregaram"
      semReler="Não foi possível reler suas perguntas."
    >
      {itens.length === 0 && (
        <Estado
          tipo="vazio"
          ilustracao="docs"
          titulo="Você ainda não perguntou"
          descricao="Peça uma dica para as famílias da cidade."
          acao="Fazer uma pergunta"
          onAcao={() => void navegar({ href: "/perguntar" })}
        />
      )}
      {itens.map((pergunta) => (
        <CartaoDaPergunta key={pergunta.id} pergunta={pergunta} />
      ))}
      <VerMais consulta={consulta} />
    </LeituraDaLista>
  )
}
