import { useEffect, useState } from "react"
import {
  CATEGORIAS_DO_RELATO,
  type CategoriaDoRelato,
  EXPLICACAO_DO_RELATO_MAX,
  enviarRelato,
  solicitarReivindicacao,
} from "@/lib/dados/negocios"
import {
  AreaDeTexto,
  Botao,
  Campo,
  Entrada,
  ErroDoCampo,
  Folha,
  FolhaCabecalho,
  Radio,
  RadioGrupo,
} from "@/src/ds"
import { linkDoWhatsApp, mensagemInicial } from "@/src/negocios/contato"
import { mensagemDaFalha } from "@/src/negocios/falha"

/**
 * Revisão da mensagem antes de abrir o WhatsApp: a pessoa lê, edita se quiser
 * e só então o link com o texto codificado é aberto.
 */
export function FolhaDoWhatsApp({
  aberta,
  onFechar,
  nome,
  telefone,
}: {
  aberta: boolean
  onFechar: () => void
  nome: string
  telefone: string | null
}) {
  const [mensagem, setMensagem] = useState(() => mensagemInicial(nome))
  useEffect(() => {
    if (aberta) setMensagem(mensagemInicial(nome))
  }, [aberta, nome])
  const link = linkDoWhatsApp(telefone, mensagem)
  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho
          titulo="Chamar no WhatsApp"
          descricao="Revise a mensagem antes de abrir o WhatsApp. Você pode mudar o texto."
        />
        <div className="grid gap-4 px-6">
          <Campo
            id="whatsapp-mensagem"
            rotulo="Mensagem"
            ajuda="A mensagem abre pronta na conversa."
            contador={`${mensagem.length}/500`}
          >
            <AreaDeTexto
              value={mensagem}
              maxLength={500}
              onChange={(ev) => setMensagem(ev.target.value)}
              className="min-h-32 p-3"
            />
          </Campo>
          <Botao
            cheio
            arredondado="bloco"
            icone="chat"
            disabled={link === null}
            onClick={() => {
              if (link === null) return
              window.open(link, "_blank", "noopener,noreferrer")
              onFechar()
            }}
          >
            Abrir WhatsApp
          </Botao>
        </div>
      </div>
    </Folha>
  )
}

/** Correção de informação pelo relato privado: assunto obrigatório e explicação opcional. */
export function FolhaDoRelato({
  aberta,
  onFechar,
  negocioId,
  aoEnviar,
}: {
  aberta: boolean
  onFechar: () => void
  negocioId: string
  aoEnviar: () => void
}) {
  const [assunto, setAssunto] = useState<CategoriaDoRelato | "">("")
  const [explicacao, setExplicacao] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState("")

  useEffect(() => {
    if (!aberta) return
    setAssunto("")
    setExplicacao("")
    setErro("")
  }, [aberta])

  const enviar = async () => {
    if (assunto === "" || ocupado) return
    setOcupado(true)
    setErro("")
    try {
      await enviarRelato(negocioId, { categoria: assunto, explicacao })
      aoEnviar()
    } catch (falha) {
      setErro(mensagemDaFalha(falha, "relato"))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho
          titulo="Corrigir informação"
          descricao="Conte o que está errado. A equipe confere antes de mudar a página."
        />
        <div className="grid gap-4 px-6">
          <RadioGrupo
            aria-label="Assunto"
            value={assunto}
            onValueChange={(valor) => setAssunto(valor as CategoriaDoRelato)}
            className="divide-y divide-linha"
          >
            {CATEGORIAS_DO_RELATO.map((opcao) => (
              // biome-ignore lint/a11y/noLabelWithoutControl: o rádio está dentro do rótulo
              <label key={opcao.valor} className="flex min-h-14 items-center gap-2 py-2">
                <Radio value={opcao.valor} className="-ml-3" />
                <span className="min-w-0">
                  <span className="block text-corpo font-semibold">{opcao.rotulo}</span>
                  <span className="block text-corpo-p text-muted-foreground">{opcao.ajuda}</span>
                </span>
              </label>
            ))}
          </RadioGrupo>
          <Campo
            id="relato-explicacao"
            rotulo="Conte com detalhes"
            opcional
            contador={`${explicacao.length}/${EXPLICACAO_DO_RELATO_MAX}`}
          >
            <AreaDeTexto
              value={explicacao}
              maxLength={EXPLICACAO_DO_RELATO_MAX}
              onChange={(ev) => setExplicacao(ev.target.value)}
              placeholder="Ex.: o telefone mudou."
              className="min-h-32 p-3"
            />
          </Campo>
          <ErroDoCampo>{erro}</ErroDoCampo>
          <Botao
            cheio
            arredondado="bloco"
            icone="send"
            disabled={assunto === ""}
            carregando={ocupado}
            onClick={() => void enviar()}
          >
            {assunto === "" ? "Escolha o assunto" : "Enviar correção"}
          </Botao>
        </div>
      </div>
    </Folha>
  )
}

export type TipoDePedido = "assumir" | "remover"

/**
 * "É meu negócio" e "Pedir remoção": os dois são PEDIDOS para análise — a
 * equipe confere e responde pelo contato antes de qualquer mudança.
 */
export function FolhaDeReivindicacao({
  aberta,
  onFechar,
  negocioId,
  tipo,
  aoEnviar,
}: {
  aberta: boolean
  onFechar: () => void
  negocioId: string
  tipo: TipoDePedido
  aoEnviar: () => void
}) {
  const [contato, setContato] = useState("")
  const [mensagem, setMensagem] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState("")

  useEffect(() => {
    if (!aberta) return
    setContato("")
    setMensagem("")
    setErro("")
  }, [aberta])

  const titulo = tipo === "assumir" ? "É meu negócio" : "Pedir remoção"
  const explicacao =
    tipo === "assumir"
      ? "Seu pedido vai para análise. A equipe confere os dados e fala com você antes de qualquer mudança."
      : "Seu pedido de remoção vai para análise. A equipe confere e fala com você antes de qualquer mudança."

  const enviar = async () => {
    if (contato.trim().length < 3 || ocupado) return
    setOcupado(true)
    setErro("")
    try {
      await solicitarReivindicacao(negocioId, {
        tipo,
        contato: contato.trim(),
        mensagem: mensagem.trim(),
      })
      aoEnviar()
    } catch (falha) {
      setErro(mensagemDaFalha(falha, "reivindicacao"))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho titulo={titulo} descricao={explicacao} />
        <div className="grid gap-4 px-6">
          <Campo
            id="reivindicacao-contato"
            rotulo="Como falar com você"
            ajuda="Telefone ou e-mail para a equipe responder."
          >
            <Entrada
              value={contato}
              maxLength={200}
              autoComplete="off"
              placeholder="Telefone ou e-mail"
              onChange={(ev) => setContato(ev.target.value)}
            />
          </Campo>
          <Campo
            id="reivindicacao-mensagem"
            rotulo="Quer contar algo?"
            opcional
            contador={`${mensagem.length}/1000`}
          >
            <AreaDeTexto
              value={mensagem}
              maxLength={1000}
              onChange={(ev) => setMensagem(ev.target.value)}
              placeholder="Ex.: sou o responsável e respondi pelo número da página."
              className="min-h-32 p-3"
            />
          </Campo>
          <ErroDoCampo>{erro}</ErroDoCampo>
          <Botao
            cheio
            arredondado="bloco"
            icone="send"
            disabled={contato.trim().length < 3}
            carregando={ocupado}
            onClick={() => void enviar()}
          >
            Enviar pedido para análise
          </Botao>
        </div>
      </div>
    </Folha>
  )
}
