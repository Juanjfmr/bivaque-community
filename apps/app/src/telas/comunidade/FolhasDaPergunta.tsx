import { useEffect, useRef, useState } from "react"
import { editarPergunta, type PerguntaDaConversa } from "@/lib/dados/perguntas"
import { AreaDeTexto, Botao, Campo, Folha, FolhaCabecalho, FolhaRelatar } from "@/src/ds"
import { rotulosDosMotivos } from "@/src/perguntas/acoes"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import { errosDoFormularioDaPergunta } from "@/src/perguntas/formulario"
import { escopoDaConta } from "@/src/sessao/cache"

/** Editar a própria pergunta: título (8 a 300) e detalhes (até 60); o tópico não muda. */
export function FolhaEditarPergunta({
  aberta,
  onFechar,
  pergunta,
  aoSalvar,
}: {
  aberta: boolean
  onFechar: () => void
  pergunta: PerguntaDaConversa["pergunta"]
  aoSalvar: () => void
}) {
  const escopo = escopoDaConta()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "pergunta", pergunta.id))).current
  const [titulo, setTitulo] = useState(pergunta.titulo)
  const [texto, setTexto] = useState(pergunta.corpo)
  const [erro, setErro] = useState("")
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!aberta) return
    setTitulo(pergunta.titulo)
    setTexto(pergunta.corpo)
    setErro("")
  }, [aberta, pergunta.titulo, pergunta.corpo])

  const erros = errosDoFormularioDaPergunta({ titulo, texto, topico: "" })
  const problema = titulo.trim() === "" ? null : (erros.titulo ?? erros.texto ?? null)
  const bloqueado = titulo.trim() === "" || problema !== null

  const salvar = () => {
    if (bloqueado || guarda.ocupado()) return
    setErro("")
    setEnviando(true)
    void guarda
      .executar(() => editarPergunta(pergunta.id, { titulo: titulo.trim(), corpo: texto.trim() }))
      .then((resultado) => {
        setEnviando(false)
        if (resultado.tipo === "enviado") aoSalvar()
        else if (resultado.tipo === "falha") setErro(mensagemDaFalha(resultado.falha, "editar"))
      })
  }

  return (
    <Folha aberta={aberta} onFechar={onFechar} alta>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho
          titulo="Editar pergunta"
          descricao="O assunto não muda. A pergunta fica com a marca de editada."
        />
        <div className="grid gap-4 px-4">
          <Campo
            id="editar-pergunta-titulo"
            rotulo="Sua pergunta"
            erro={titulo.trim() === "" ? undefined : erros.titulo}
            contador={titulo !== "" ? `${titulo.length}/300` : undefined}
          >
            <AreaDeTexto
              value={titulo}
              maxLength={300}
              onChange={(ev) => setTitulo(ev.target.value)}
              className="min-h-24"
            />
          </Campo>
          <Campo
            id="editar-pergunta-detalhes"
            rotulo="Detalhes"
            opcional
            erro={erros.texto}
            contador={texto !== "" ? `${texto.length}/60` : undefined}
          >
            <AreaDeTexto
              value={texto}
              maxLength={60}
              onChange={(ev) => setTexto(ev.target.value)}
              className="min-h-20"
            />
          </Campo>
          {erro !== "" && (
            <p role="alert" className="text-corpo-p text-fechado">
              {erro}
            </p>
          )}
          <Botao
            cheio
            arredondado="bloco"
            icone="check"
            carregando={enviando}
            disabled={bloqueado}
            onClick={salvar}
          >
            Salvar alterações
          </Botao>
        </div>
      </div>
    </Folha>
  )
}

/** Denúncia da pergunta ou de uma resposta, com motivo fechado e nota opcional. */
export function FolhaDenunciar({
  aberta,
  onFechar,
  enviando,
  aoEnviar,
}: {
  aberta: boolean
  onFechar: () => void
  enviando: boolean
  aoEnviar: (relato: { motivo: string; nota: string }) => void
}) {
  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <FolhaRelatar
        titulo="Denunciar para a moderação"
        descricao="Conte o que está errado. A equipe confere antes de decidir."
        opcoes={[...rotulosDosMotivos()]}
        aoEnviar={aoEnviar}
        enviando={enviando}
      />
    </Folha>
  )
}
