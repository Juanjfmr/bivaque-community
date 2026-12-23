import { Browser } from "@capacitor/browser"
import { Capacitor } from "@capacitor/core"
import { useEffect, useRef, useState } from "react"
import { Botao, Campo, CodigoOTP, Entrada, ErroDoCampo } from "@/src/ds"
import { mascararEmail } from "@/src/entrada/estrutura/fluxo"
import { mensagemDoCodigo } from "@/src/entrada/respostas"
import { enviarCodigo, iniciarGoogle, verificarCodigo } from "@/src/entrada/servidor"
import { MolduraDaEntrada } from "./MolduraDaEntrada"

const ERRO_GOOGLE = "Não foi possível entrar com o Google. Tente de novo."

export function Conta({
  redirect,
  erroGoogle,
  conectado,
  verNegocios,
}: {
  redirect: string | null
  erroGoogle: boolean
  conectado: boolean
  verNegocios: () => void
}) {
  const [passo, setPasso] = useState(erroGoogle ? "email" : "abertura")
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

  function ir(destino: string) {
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

  function conferir() {
    if (codigo.length !== 6 || bloqueado) return
    void agir(async () => {
      const envio = verificarCodigo(email.trim(), codigo)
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

  if (passo === "abertura") {
    return (
      <MolduraDaEntrada
        passo={passo}
        cenaAlta
        ajuda
        titulo="Gente de confiança, perto de casa."
        descricao="O Bivaque aproxima famílias militares que moram na mesma cidade."
      >
        <Botao cheio tamanho="g" onClick={() => ir("email")}>
          Começar
        </Botao>
        <Botao cheio variante="texto" onClick={verNegocios}>
          Ver negócios sem conta
        </Botao>
      </MolduraDaEntrada>
    )
  }

  const noCodigo = passo === "codigo"
  return (
    <MolduraDaEntrada
      passo={passo}
      ajuda
      titulo={noCodigo ? "Digite o código" : "Crie sua conta ou entre"}
      descricao={
        noCodigo
          ? `Enviamos seis números para ${mascararEmail(email)}.`
          : "Use seu e-mail ou a sua conta do Google."
      }
      progresso={{ atual: 1, total: 5 }}
      {...(!ocupado ? { voltar: () => ir(noCodigo ? "email" : "abertura") } : {})}
    >
      <form
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          if (noCodigo) conferir()
          else pedirCodigo()
        }}
      >
        {noCodigo ? (
          <CodigoOTP
            valor={codigo}
            alterar={(valor) => {
              setCodigo(valor)
              setErro("")
            }}
            erro={erro}
            autoFocus={false}
            disabled={ocupado}
          />
        ) : (
          <Campo id="entrada-email" rotulo="E-mail" erro={erro}>
            <Entrada
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(evento) => {
                setEmail(evento.target.value)
                setErro("")
              }}
              disabled={ocupado}
            />
          </Campo>
        )}
        <Botao
          type="submit"
          cheio
          tamanho="g"
          carregando={ocupado}
          disabled={!conectado || bloqueado || (noCodigo ? codigo.length !== 6 : !email.trim())}
        >
          {noCodigo ? "Confirmar código" : "Mandar código"}
        </Botao>
      </form>
      {noCodigo ? (
        <div className="flex flex-wrap justify-between gap-2">
          <Botao variante="texto" disabled={ocupado} onClick={() => ir("email")}>
            Trocar e-mail
          </Botao>
          <Botao
            variante="texto"
            disabled={!conectado || ocupado || segundos > 0}
            onClick={pedirCodigo}
          >
            {segundos > 0 ? `Reenviar em ${segundos} s` : "Reenviar código"}
          </Botao>
        </div>
      ) : (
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
    </MolduraDaEntrada>
  )
}
