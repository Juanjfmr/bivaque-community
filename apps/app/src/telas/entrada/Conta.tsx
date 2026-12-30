import { Browser } from "@capacitor/browser"
import { Capacitor } from "@capacitor/core"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { Botao, Campo, CodigoOTP, Entrada, ErroDoCampo } from "@/src/ds"
import { consultaDeOpcoes } from "@/src/entrada/opcoes"
import { mensagemDoCodigo } from "@/src/entrada/respostas"
import {
  esquecerRespostas,
  guardarRespostas,
  lerRespostas,
  type ViaEscolhida,
} from "@/src/entrada/respostas-iniciais"
import { enviarCodigo, iniciarGoogle, verificarCodigo } from "@/src/entrada/servidor"
import { AberturaDaEntrada, Garantia, MolduraDaEntrada } from "./MolduraDaEntrada"
import { PassoCidade } from "./PassoCidade"
import { PassoMomento } from "./PassoMomento"
import { PassoParticipar, PassoPrecisa, PassoResposta, PedidoDaPessoa } from "./PassosDoVisitante"
import { PedirChave } from "./PedirChave"

const EMAIL_MILITAR = /^[^@\s]+@(?:[a-z\d-]+\.)+mil\.br$/i

/** As perguntas vêm antes da conta; o servidor só entra em cena no código do e-mail ou no Google. */
type Passo =
  | "abertura"
  | "cidade"
  | "precisa"
  | "momento"
  | "resposta"
  | "participar"
  | "pedir"
  | "email"
  | "codigo"

const ERRO_GOOGLE = "Não foi possível entrar com o Google. Tente de novo."

export function Conta({
  redirect,
  erroGoogle,
  conectado,
}: {
  redirect: string | null
  erroGoogle: boolean
  conectado: boolean
}) {
  const cliente = useQueryClient()
  const [passo, setPasso] = useState<Passo>(erroGoogle ? "email" : "abertura")
  const [respostas, setRespostas] = useState(lerRespostas)
  /** "Já tenho conta": só entra, sem perguntas */
  const [voltando, setVoltando] = useState(false)
  const [email, setEmail] = useState("")
  const [codigo, setCodigo] = useState("")
  const [erro, setErro] = useState("")
  const [google, setGoogle] = useState(erroGoogle ? ERRO_GOOGLE : "")
  const [aguardandoGoogle, setAguardandoGoogle] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const emCurso = useRef(false)
  const [espera, setEspera] = useState(0)
  const [bloqueio, setBloqueio] = useState(0)
  const [agora, setAgora] = useState(Date.now)
  const segundos = Math.max(0, Math.ceil((espera - agora) / 1000))
  const bloqueado = agora < bloqueio
  const militar = respostas.via === "militar"

  useEffect(() => {
    if (agora >= Math.max(espera, bloqueio)) return
    const id = window.setTimeout(() => setAgora(Date.now()), 1000)
    return () => window.clearTimeout(id)
  }, [agora, espera, bloqueio])

  useEffect(() => {
    if (!erroGoogle) return
    setPasso("email")
    setGoogle(ERRO_GOOGLE)
  }, [erroGoogle])

  useEffect(() => {
    if (!aguardandoGoogle) return
    const listener = Browser.addListener("browserFinished", () => {
      setAguardandoGoogle(false)
      setGoogle(ERRO_GOOGLE)
    })
    return () => {
      void listener.then((registro) => registro.remove()).catch(() => undefined)
    }
  }, [aguardandoGoogle])

  function responder(mudancas: Parameters<typeof guardarRespostas>[0], destino: Passo) {
    setRespostas(guardarRespostas(mudancas))
    ir(destino)
  }

  function escolherVia(via: Exclude<ViaEscolhida, "">) {
    responder({ via }, "email")
  }

  /** Quem já tem conta não leva respostas de uma entrada que não vai fazer. */
  function entrar() {
    esquecerRespostas()
    setRespostas(lerRespostas())
    setVoltando(true)
    ir("email")
  }

  function ir(destino: Passo) {
    setCodigo("")
    setErro("")
    setPasso(destino)
  }

  async function agir(executar: () => Promise<void>) {
    if (!conectado || emCurso.current) return
    emCurso.current = true
    setOcupado(true)
    setErro("")
    setGoogle("")
    try {
      await executar()
    } finally {
      emCurso.current = false
      setOcupado(false)
    }
  }

  function esperar(seg: number, bloquear: boolean) {
    const atual = Date.now()
    const ate = atual + seg * 1000
    setAgora(atual)
    setEspera(ate)
    if (bloquear) setBloqueio(ate)
  }

  function pedirCodigo() {
    if (bloqueado || (passo === "codigo" && segundos > 0)) return
    if (militar && !EMAIL_MILITAR.test(email.trim())) {
      setErro("Use um e-mail que termina em .mil.br.")
      return
    }
    void agir(async () => {
      const resultado = await enviarCodigo(email.trim())
      if (resultado.estado === "enviado") {
        esperar(resultado.reenviarEm, false)
        ir("codigo")
      } else {
        if (resultado.estado === "limite") esperar(resultado.reenviarEm, true)
        setErro(mensagemDoCodigo(resultado))
      }
    })
  }

  /** O sexto número já confere, sem precisar de botão. */
  function conferir(numeros: string) {
    if (numeros.length !== 6 || bloqueado) return
    void agir(async () => {
      const envio = verificarCodigo(email.trim(), numeros)
      setCodigo("")
      const resultado = await envio
      if (resultado.estado === "limite") esperar(resultado.reenviarEm, true)
      setErro(mensagemDoCodigo(resultado))
    })
  }

  function comGoogle() {
    void agir(async () => {
      try {
        const url = await iniciarGoogle("google", redirect)
        if (Capacitor.isNativePlatform()) {
          setAguardandoGoogle(true)
          await Browser.open({ url })
        } else window.location.assign(url)
      } catch {
        setAguardandoGoogle(false)
        setGoogle("Não foi possível abrir o Google. Tente de novo.")
      }
    })
  }

  if (passo === "abertura")
    return (
      <AberturaDaEntrada
        comecar={() => {
          setVoltando(false)
          ir("cidade")
        }}
        entrar={entrar}
      />
    )

  if (passo === "cidade")
    return (
      <PassoCidade
        conectado={conectado}
        barra={1}
        voltar={() => ir("abertura")}
        escolher={({ nome, uf, ibgeCode }) =>
          responder({ cidade: nome, uf, cidadeIbge: ibgeCode, bairro: "", momento: "" }, "precisa")
        }
      />
    )

  if (passo === "precisa")
    return (
      <PassoPrecisa
        cidade={respostas.cidade}
        voltar={() => ir("cidade")}
        seguir={(precisa) => {
          // adianta a quantidade para ela já estar pronta depois da próxima pergunta
          const opcoes = consultaDeOpcoes(respostas.cidadeIbge, precisa)
          if (opcoes.enabled) void cliente.prefetchQuery(opcoes)
          responder({ precisa }, "momento")
        }}
      />
    )

  if (passo === "momento")
    return (
      <PassoMomento
        cidade={respostas.cidade}
        cidadeIbge={respostas.cidadeIbge}
        inicial={respostas}
        antes={<PedidoDaPessoa precisa={respostas.precisa} />}
        barra={3}
        voltar={() => ir("precisa")}
        concluir={({ bairro, momento, dataChegada, dataSaida, destinoIbge }) =>
          responder(
            {
              bairro: bairro ?? "",
              momento: momento ?? "",
              dataChegada: dataChegada ?? "",
              dataSaida: dataSaida ?? "",
              destinoIbge: destinoIbge ?? "",
            },
            respostas.precisa === "" ? "participar" : "resposta",
          )
        }
      />
    )

  if (passo === "resposta")
    return (
      <PassoResposta
        precisa={respostas.precisa}
        cidade={respostas.cidade}
        cidadeIbge={respostas.cidadeIbge}
        criar={() => ir("participar")}
        entrar={entrar}
        voltar={() => ir("momento")}
      />
    )

  if (passo === "participar")
    return (
      <PassoParticipar
        escolher={escolherVia}
        pedir={() => ir("pedir")}
        entrar={entrar}
        voltar={() => ir(respostas.precisa === "" ? "momento" : "resposta")}
      />
    )

  if (passo === "pedir")
    return (
      <PedirChave
        conectado={conectado}
        tenho={() => escolherVia("familiar")}
        voltar={() => ir("participar")}
      />
    )

  if (passo === "codigo")
    return (
      <MolduraDaEntrada
        passo="codigo"
        ajuda
        titulo="Digite o código"
        descricao={
          <>
            Mandamos seis números para{" "}
            <b className="font-semibold text-foreground wrap-anywhere">{email.trim()}</b>
          </>
        }
        voltar={ocupado ? undefined : () => ir("email")}
      >
        <form
          onSubmit={(evento) => {
            evento.preventDefault()
            conferir(codigo)
          }}
        >
          <CodigoOTP
            valor={codigo}
            alterar={(valor) => {
              setCodigo(valor)
              setErro("")
              conferir(valor)
            }}
            erro={erro}
            autoFocus={false}
            disabled={ocupado || !conectado}
          />
        </form>
        <p role="status" className="text-center text-corpo-p text-muted-foreground empty:hidden">
          {ocupado && "Conferindo…"}
        </p>
        <div className="flex flex-wrap justify-between gap-2">
          <Botao variante="texto" disabled={ocupado} onClick={() => ir("email")}>
            Trocar e-mail
          </Botao>
          <Botao
            variante="texto"
            className="num"
            disabled={!conectado || ocupado || segundos > 0}
            onClick={pedirCodigo}
          >
            {segundos > 0 ? `Reenviar em ${segundos} s` : "Reenviar código"}
          </Botao>
        </div>
      </MolduraDaEntrada>
    )

  const textos = militar
    ? {
        titulo: "Qual é seu e-mail militar?",
        descricao: "É o que termina em .mil.br. Mandamos um código para ele.",
      }
    : voltando
      ? {
          titulo: "Bom ver você de novo",
          descricao: "Use o mesmo e-mail ou a conta do Google com que você entrou.",
        }
      : {
          titulo: "Crie sua conta ou entre",
          descricao: "Use seu e-mail ou a sua conta do Google.",
        }
  return (
    <MolduraDaEntrada
      passo="email"
      ajuda
      {...textos}
      voltar={ocupado ? undefined : () => ir(respostas.via === "" ? "abertura" : "participar")}
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          pedirCodigo()
        }}
      >
        <Campo id="entrada-email" rotulo={militar ? "E-mail institucional" : "E-mail"} erro={erro}>
          <Entrada
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            enterKeyHint="send"
            required
            value={email}
            {...(militar ? { placeholder: "nome@unidade.mil.br" } : {})}
            onChange={(evento) => {
              setEmail(evento.target.value)
              setErro("")
            }}
            disabled={ocupado}
          />
        </Campo>
        <Botao
          type="submit"
          cheio
          tamanho="g"
          carregando={ocupado}
          disabled={!conectado || bloqueado || !email.trim()}
        >
          Mandar código
        </Botao>
      </form>
      {!militar && (
        <>
          <Botao
            cheio
            variante="contorno"
            disabled={!conectado || ocupado || aguardandoGoogle}
            onClick={comGoogle}
          >
            Continuar com Google
          </Botao>
          <ErroDoCampo>{google}</ErroDoCampo>
        </>
      )}
      <Garantia>As outras famílias não veem seu e-mail.</Garantia>
    </MolduraDaEntrada>
  )
}
