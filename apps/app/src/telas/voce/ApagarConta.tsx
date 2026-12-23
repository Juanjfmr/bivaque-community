import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { preservarReciboDeExclusao } from "@/lib/api/cliente"
import type { PedidoDeExclusao } from "@/lib/dados/voce"
import { pedirExclusao } from "@/lib/dados/voce"
import { Botao, BotaoIcone, Campo, Entrada, Esqueleto } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { falhaDaSessaoSemDado, useSessao } from "@/src/sessao/useSessao"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import {
  chaveDaTelaDeExclusao,
  PALAVRA_DA_EXCLUSAO,
  palavraConfirmaExclusao,
  pedirExclusaoComGuarda,
} from "@/src/voce/exclusao"
import { mensagemDaFalhaDaExclusao } from "@/src/voce/falha"
import { textoDoPrazoDeExclusao } from "@/src/voce/formato"
import { limparAparelhoDepoisDaExclusao } from "@/src/voce/limpeza-da-exclusao"

/**
 * Apagar a conta (`/apagar-conta`): o aviso inteiro, a confirmação digitando
 * APAGAR e o prazo que o servidor informa. Fica fora da guarda das abas para o
 * pedido poder ficar na tela depois que o servidor encerra a sessão.
 */
export function ApagarConta() {
  const sessao = useSessao()
  const escopoDaSessao =
    sessao.data?.estado === "conta" || sessao.data?.estado === "entrada" ? sessao.data.escopo : null
  const ultimoEscopo = useRef<string | null>(escopoDaSessao)
  if (escopoDaSessao !== null) ultimoEscopo.current = escopoDaSessao
  const chave = chaveDaTelaDeExclusao(escopoDaSessao, ultimoEscopo.current)
  return <TelaDeApagarConta key={chave} escopo={chave} />
}

function TelaDeApagarConta({ escopo }: { escopo: string }) {
  const sessao = useSessao()
  const navegar = useNavigate()
  const cliente = useQueryClient()
  const guarda = criarGuardaDeEnvio(chaveDeEnvio(escopo, "exclusao"))
  const recibo = useRef<AbortController | null>(null)
  const incerto = useRef(false)
  const montado = useRef(true)
  const [palavra, setPalavra] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [resultado, setResultado] = useState<PedidoDeExclusao | null>(null)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
      recibo.current?.abort()
    }
  }, [])

  const pedir = async () => {
    setErro("")
    if (enviando || guarda.ocupado()) return
    if (recibo.current === null) {
      const controlador = new AbortController()
      recibo.current = controlador
      preservarReciboDeExclusao(controlador.signal)
    }
    setEnviando(true)
    const resposta = await pedirExclusaoComGuarda({
      guarda,
      palavra,
      incertoAnterior: incerto.current,
      pedir: () => pedirExclusao(),
      mensagem: (falha, incerta) => mensagemDaFalhaDaExclusao(falha, incerta),
    })
    if (resposta.tipo === "falha") {
      if (!montado.current) return
      setEnviando(false)
      incerto.current = resposta.incerta
      if (!resposta.incerta) {
        recibo.current?.abort()
        recibo.current = null
      }
      setErro(resposta.mensagem)
      return
    }
    if (resposta.tipo === "cancelada" || resposta.tipo === "ignorada") {
      if (montado.current) setEnviando(false)
      return
    }
    incerto.current = false
    if (montado.current) {
      setEnviando(false)
      setPalavra("")
      setResultado(resposta.pedido)
    }
    if (escopoDaConta() === escopo) await limparAparelhoDepoisDaExclusao(escopo, cliente)
  }

  const conteudoDaConta = sessao.data?.estado === "conta"
  const voltarPara = conteudoDaConta ? "/voce" : "/"

  let conteudo = (
    <div className="grid gap-3" role="status" aria-label="Carregando">
      <Esqueleto variante="titulo" />
      <Esqueleto variante="cartao" />
    </div>
  )

  if (resultado !== null) {
    conteudo = (
      <section
        aria-labelledby="titulo-pedido-registrado"
        className="grid gap-3 rounded-folha bg-card p-4"
      >
        <h2 id="titulo-pedido-registrado" className="disp text-titulo-3">
          Pedido registrado
        </h2>
        <p role="status" className="text-corpo wrap-break-word">
          {textoDoPrazoDeExclusao(resultado.pedido.prazoEm)}
        </p>
        <p className="text-corpo-p text-muted-foreground">
          Sua sessão foi encerrada e você não consegue entrar de novo. Guarde a data para
          acompanhar.
        </p>
        <Botao variante="tonal" className="self-start" onClick={() => void navegar({ href: "/" })}>
          Ir para o Início
        </Botao>
      </section>
    )
  } else if (falhaDaSessaoSemDado(sessao)) {
    conteudo = <ErroDeLeitura erro={sessao.error} tentar={() => void sessao.refetch()} />
  } else if (sessao.data === undefined) {
    conteudo = (
      <div className="grid gap-3" role="status" aria-label="Carregando">
        <Esqueleto variante="cartao" />
      </div>
    )
  } else if (sessao.data.estado !== "conta") {
    conteudo = (
      <div className="grid gap-3 rounded-folha bg-card p-4">
        <p className="text-corpo text-muted-foreground">
          Entre na sua conta para pedir a exclusão. Antes de confirmar, você vê o que sai e o prazo.
        </p>
        <Botao
          className="self-start"
          onClick={() => void navegar({ href: caminhoDeEntrada("/apagar-conta") })}
        >
          Entrar
        </Botao>
      </div>
    )
  } else {
    conteudo = (
      <>
        <section
          aria-labelledby="titulo-exclusao-agora"
          className="grid gap-2 rounded-folha bg-card p-4"
        >
          <h2 id="titulo-exclusao-agora" className="disp text-titulo-3">
            O que acontece agora
          </h2>
          <p className="text-corpo wrap-break-word">
            Sua sessão é encerrada e seu perfil fica oculto. O que você publicou continua atribuído
            ao seu nome de exibição.
          </p>
        </section>

        <section
          aria-labelledby="titulo-exclusao-prazo"
          className="grid gap-2 rounded-folha bg-card p-4"
        >
          <h2 id="titulo-exclusao-prazo" className="disp text-titulo-3">
            O que sai no prazo
          </h2>
          <p className="text-corpo wrap-break-word">
            Sua conta, credenciais, perfil e fotos, preferências e vínculos são apagados em até 15
            dias. Convites familiares pendentes são encerrados; a conta de quem foi convidado
            continua igual.
          </p>
        </section>

        <section
          aria-labelledby="titulo-exclusao-permanece"
          className="grid gap-2 rounded-folha bg-card p-4"
        >
          <h2 id="titulo-exclusao-permanece" className="disp text-titulo-3">
            O que permanece
          </h2>
          <p className="text-corpo wrap-break-word">
            Denúncias e registros de moderação ficam anonimizados para a segurança da comunidade.
            Registros de acesso ficam guardados por 6 meses, conforme o Marco Civil da Internet
            (art. 15).
          </p>
          <p className="text-corpo-p text-muted-foreground">
            Se tiver dúvida, procure o canal de ajuda do Bivaque antes de apagar a conta.
          </p>
        </section>

        <form
          noValidate
          className="grid gap-3 rounded-folha bg-card p-4"
          onSubmit={(evento) => {
            evento.preventDefault()
            void pedir()
          }}
        >
          <Campo
            id="exclusao-palavra"
            rotulo={`Digite ${PALAVRA_DA_EXCLUSAO} para confirmar`}
            ajuda="A exclusão não pode ser desfeita."
            erro={erro === "" ? undefined : erro}
            className="gap-2"
          >
            <Entrada
              id="exclusao-palavra"
              name="confirmacao"
              autoComplete="off"
              value={palavra}
              disabled={enviando}
              onChange={(evento) => {
                setPalavra(evento.target.value)
                setErro("")
              }}
            />
          </Campo>
          <Botao
            type="submit"
            variante="perigo"
            cheio
            icone="delete_forever"
            carregando={enviando}
            textoCarregando="Apagando"
            disabled={!palavraConfirmaExclusao(palavra) || enviando}
          >
            Apagar a conta
          </Botao>
        </form>
      </>
    )
  }

  return (
    <main className="h-full overflow-y-auto overscroll-contain bg-background">
      <div className="mx-auto grid w-full max-w-2xl gap-4 px-4 pt-6 pb-10">
        <header className="flex items-center gap-2">
          <BotaoIcone
            icone="arrow_back"
            rotulo="Voltar"
            disabled={enviando}
            onClick={() => void navegar({ href: voltarPara })}
          />
          <h1 className="disp min-w-0 flex-1 text-titulo-2 wrap-break-word">Apagar a conta</h1>
        </header>
        {conteudo}
      </div>
    </main>
  )
}
