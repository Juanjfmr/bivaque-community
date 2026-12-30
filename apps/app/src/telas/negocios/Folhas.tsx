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
  Confirmacao,
  Entrada,
  ErroDoCampo,
  Folha,
  FolhaCabecalho,
  LinhaTarefa,
  type NomeIcone,
  Radio,
  RadioGrupo,
} from "@/src/ds"
import { mensagemDaFalha } from "@/src/negocios/falha"
import { type AcaoDaFicha, MOTIVOS_DA_REMOCAO } from "@/src/negocios/ficha"

const AJUSTE_MAX = 380

const ICONES: Readonly<Record<AcaoDaFicha["folha"], NomeIcone>> = {
  assumir: "storefront",
  corrigir: "edit",
  remover: "delete",
}

/** "É seu negócio?": assumir, corrigir ou pedir remoção, cada um na própria folha. */
export function FolhaDoNegocio({
  aberta,
  onFechar,
  nome,
  acoes,
  escolher,
}: {
  aberta: boolean
  onFechar: () => void
  nome: string
  acoes: readonly AcaoDaFicha[]
  escolher: (folha: AcaoDaFicha["folha"]) => void
}) {
  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho titulo="É seu negócio?" descricao={nome} />
        <div className="divide-y divide-linha px-6">
          {acoes.map((acao) => (
            <div key={acao.folha}>
              <LinhaTarefa
                icone={ICONES[acao.folha]}
                titulo={acao.titulo}
                texto={acao.texto}
                onClick={() => escolher(acao.folha)}
              />
            </div>
          ))}
        </div>
        <p className="px-6 pt-3 text-corpo-p text-muted-foreground">
          Assumir ou pedir remoção é um pedido para análise. A equipe confere antes de mudar
          qualquer coisa.
        </p>
      </div>
    </Folha>
  )
}

/** Correção é um texto só; vai para a mesma fila privada do relato, com o assunto "Outro". */
export function FolhaDaCorrecao({
  aberta,
  onFechar,
  negocioId,
  nome,
  aoEnviar,
  aoVoltar,
}: {
  aberta: boolean
  onFechar: () => void
  negocioId: string
  nome: string
  aoEnviar: () => void
  aoVoltar: () => void
}) {
  const [ajuste, setAjuste] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState("")

  useEffect(() => {
    if (!aberta) return
    setAjuste("")
    setErro("")
  }, [aberta])

  const enviar = async () => {
    if (ajuste.trim() === "" || ocupado) return
    setOcupado(true)
    setErro("")
    try {
      await enviarRelato(negocioId, { categoria: "outro", explicacao: ajuste })
      aoEnviar()
    } catch (falha) {
      setErro(mensagemDaFalha(falha, "correcao"))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho titulo="Corrigir informação" descricao={nome} />
        <div className="grid gap-4 px-6">
          <Campo
            id="corrigir-ajuste"
            rotulo="O que precisa mudar?"
            ajuda="A gente confere a sugestão antes de alterar o negócio. Evite dados pessoais."
            contador={`${ajuste.length}/${AJUSTE_MAX}`}
          >
            <AreaDeTexto
              id="corrigir-ajuste"
              value={ajuste}
              maxLength={AJUSTE_MAX}
              onChange={(ev) => setAjuste(ev.target.value)}
              placeholder="Ex.: agora só atende aos sábados."
              className="min-h-28"
            />
          </Campo>
          <ErroDoCampo>{erro}</ErroDoCampo>
          <div className="grid gap-1">
            <Botao
              cheio
              arredondado="bloco"
              disabled={ajuste.trim() === ""}
              carregando={ocupado}
              onClick={() => void enviar()}
            >
              Enviar correção
            </Botao>
            <Botao variante="texto" cheio onClick={aoVoltar}>
              Voltar
            </Botao>
          </div>
        </div>
      </div>
    </Folha>
  )
}

/** Relato privado sobre o negócio: assunto obrigatório e explicação opcional. */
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
          titulo="Relatar um problema"
          descricao="Só a equipe lê. Ela confere antes de decidir o que fazer com a página."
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
              placeholder="Ex.: cobrou e não apareceu."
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
            {assunto === "" ? "Escolha o assunto" : "Enviar relato"}
          </Botao>
        </div>
      </div>
    </Folha>
  )
}

/**
 * "Assumir negócio" é um PEDIDO para análise: a equipe confere e responde pelo contato antes
 * de qualquer mudança.
 */
export function FolhaDeAssumir({
  aberta,
  onFechar,
  negocioId,
  nome,
  aoEnviar,
  aoVoltar,
}: {
  aberta: boolean
  onFechar: () => void
  negocioId: string
  nome: string
  aoEnviar: () => void
  aoVoltar: () => void
}) {
  const [mensagem, setMensagem] = useState("")
  const pedido = usePedido(aberta, negocioId, aoEnviar)

  useEffect(() => {
    if (aberta) setMensagem("")
  }, [aberta])

  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho titulo="Assumir negócio" descricao={nome} />
        <div className="grid gap-4 px-6">
          <p className="text-corpo text-muted-foreground">
            Seu pedido vai para análise. A equipe confere os dados e fala com você antes de qualquer
            mudança.
          </p>
          <CampoDoContato pedido={pedido} />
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
              placeholder="Ex.: sou o responsável e respondo pelo número da página."
              className="min-h-32 p-3"
            />
          </Campo>
          <ErroDoCampo>{pedido.erro}</ErroDoCampo>
          <div className="grid gap-1">
            <Botao
              cheio
              arredondado="bloco"
              icone="send"
              disabled={!pedido.pronto}
              carregando={pedido.ocupado}
              onClick={() => void pedido.enviar("assumir", mensagem)}
            >
              Enviar pedido para análise
            </Botao>
            <Botao variante="texto" cheio onClick={aoVoltar}>
              Voltar
            </Botao>
          </div>
        </div>
      </div>
    </Folha>
  )
}

/** "Pedir remoção": motivo, contato e confirmação. A página fica no ar até a equipe conferir. */
export function FolhaDeRemocao({
  aberta,
  onFechar,
  negocioId,
  nome,
  aoEnviar,
  aoVoltar,
}: {
  aberta: boolean
  onFechar: () => void
  negocioId: string
  nome: string
  aoEnviar: () => void
  aoVoltar: () => void
}) {
  const [motivo, setMotivo] = useState("")
  const [confirmando, setConfirmando] = useState(false)
  const pedido = usePedido(aberta, negocioId, aoEnviar)

  useEffect(() => {
    if (aberta) setMotivo("")
  }, [aberta])

  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho titulo="Pedir remoção" descricao={nome} />
        <div className="grid gap-4 px-6">
          <div>
            <h3 id="motivo-remocao" className="text-corpo font-semibold">
              Por que tirar o negócio?
            </h3>
            <RadioGrupo
              aria-labelledby="motivo-remocao"
              value={motivo}
              onValueChange={(valor) => setMotivo(String(valor))}
            >
              {MOTIVOS_DA_REMOCAO.map((opcao) => (
                // biome-ignore lint/a11y/noLabelWithoutControl: o rádio está dentro do rótulo
                <label key={opcao} className="flex min-h-12 items-center gap-2 text-corpo">
                  <Radio value={opcao} className="-ml-3" />
                  {opcao}
                </label>
              ))}
            </RadioGrupo>
          </div>
          <CampoDoContato pedido={pedido} />
          <ErroDoCampo>{pedido.erro}</ErroDoCampo>
          <div className="grid gap-1">
            <Botao
              variante="perigo"
              cheio
              arredondado="bloco"
              disabled={motivo === "" || !pedido.pronto}
              carregando={pedido.ocupado}
              onClick={() => setConfirmando(true)}
            >
              Pedir remoção
            </Botao>
            <Botao variante="texto" cheio onClick={aoVoltar}>
              Voltar
            </Botao>
          </div>
        </div>
      </div>
      <Confirmacao
        aberta={confirmando}
        alterar={setConfirmando}
        titulo="Pedir para tirar este negócio?"
        detalhe="A gente confere antes. Até lá, a página continua no ar."
        aceitar="Enviar pedido"
        manter="Cancelar"
        executar={() => void pedido.enviar("remover", `Motivo: ${motivo}`)}
      />
    </Folha>
  )
}

type Pedido = ReturnType<typeof usePedido>

/** O contato e o envio que "Assumir" e "Pedir remoção" dividem. */
function usePedido(aberta: boolean, negocioId: string, aoEnviar: () => void) {
  const [contato, setContato] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState("")

  useEffect(() => {
    if (!aberta) return
    setContato("")
    setErro("")
  }, [aberta])

  const pronto = contato.trim().length >= 3
  const enviar = async (tipo: "assumir" | "remover", mensagem: string) => {
    if (!pronto || ocupado) return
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
  return { contato, setContato, ocupado, erro, pronto, enviar }
}

function CampoDoContato({ pedido }: { pedido: Pedido }) {
  return (
    <Campo
      id="reivindicacao-contato"
      rotulo="Como falar com você"
      ajuda="Telefone ou e-mail para a equipe responder."
    >
      <Entrada
        value={pedido.contato}
        maxLength={200}
        autoComplete="off"
        placeholder="Telefone ou e-mail"
        onChange={(ev) => pedido.setContato(ev.target.value)}
      />
    </Campo>
  )
}
