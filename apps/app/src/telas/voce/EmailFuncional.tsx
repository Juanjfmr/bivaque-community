import { useEffect, useRef, useState } from "react"
import { Botao, Campo, CodigoOTP, Entrada } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import {
  confirmarCodigoFuncional,
  pedirCodigoFuncional,
  textoDaEspera,
} from "@/src/voce/email-funcional"

/**
 * Confirmação pelo e-mail funcional, em dois passos: endereço e código. O
 * endereço vive só no estado deste componente e some quando a tela fecha.
 */
export function EmailFuncional({
  escopo,
  aoConfirmar,
  aoRecusarCodigo,
  aoMudarDePasso,
}: {
  escopo: string
  aoConfirmar: (mensagem: string) => void
  /** O servidor recusou o código: relê a situação, que pode ter mudado em outra tela. */
  aoRecusarCodigo: () => void
  /** Com o código enviado, a tela deixa só esta ação à vista. */
  aoMudarDePasso: (noCodigo: boolean) => void
}) {
  const guarda = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "verificacao", "email-funcional")),
  ).current
  const montado = useRef(true)
  const [passo, setPasso] = useState<"email" | "codigo">("email")
  const [email, setEmail] = useState("")
  const [codigo, setCodigo] = useState("")
  const [erro, setErro] = useState("")
  const [aviso, setAviso] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [espera, setEspera] = useState(0)
  const [agora, setAgora] = useState(Date.now)
  const segundos = Math.max(0, Math.ceil((espera - agora) / 1000))

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  useEffect(() => {
    if (agora >= espera) return
    const id = window.setTimeout(() => setAgora(Date.now()), 1000)
    return () => window.clearTimeout(id)
  }, [agora, espera])

  const esperar = (reenviarEm: number) => {
    const atual = Date.now()
    setAgora(atual)
    setEspera(atual + reenviarEm * 1000)
  }

  const pedirCodigo = async () => {
    if (ocupado || segundos > 0) return
    setOcupado(true)
    setErro("")
    setAviso("")
    const resultado = await guarda.executar(() => pedirCodigoFuncional(email))
    if (resultado.tipo === "enviado" && resultado.valor.estado === "ja-confirmado") {
      aoConfirmar("Sua conta já está confirmada.")
    }
    if (!montado.current) return
    setOcupado(false)
    if (resultado.tipo !== "enviado") return
    const pedido = resultado.valor
    if (pedido.estado === "enviado") {
      esperar(pedido.reenviarEm)
      setCodigo("")
      if (passo === "codigo") setAviso("Enviamos outro código.")
      setPasso("codigo")
      aoMudarDePasso(true)
    } else if (pedido.estado === "limite") {
      esperar(pedido.reenviarEm)
      setErro(pedido.mensagem)
    } else if (pedido.estado === "recusado") {
      setErro(pedido.mensagem)
    }
  }

  const conferir = async (numeros: string) => {
    if (ocupado || numeros.length !== 6) return
    setOcupado(true)
    setErro("")
    setAviso("")
    const resultado = await guarda.executar(() => confirmarCodigoFuncional(numeros))
    if (resultado.tipo === "enviado" && resultado.valor.estado === "confirmado") {
      aoConfirmar("Conta confirmada. Todos os recursos estão liberados.")
    }
    if (!montado.current) return
    setOcupado(false)
    if (resultado.tipo !== "enviado" || resultado.valor.estado === "confirmado") return
    setErro(resultado.valor.mensagem)
    if (resultado.valor.estado === "codigo-invalido") {
      setCodigo("")
      aoRecusarCodigo()
    }
  }

  const noCodigo = passo === "codigo"
  return (
    <form
      noValidate
      className="grid gap-4 rounded-folha bg-card p-4"
      onSubmit={(evento) => {
        evento.preventDefault()
        if (noCodigo) void conferir(codigo)
        else void pedirCodigo()
      }}
    >
      <h2 className="disp text-titulo-3">
        {noCodigo ? "Digite o código" : "Confirmar pelo e-mail funcional"}
      </h2>
      <p className="text-corpo-p text-muted-foreground wrap-anywhere">
        {noCodigo
          ? `Enviamos seis números para ${email.trim()}. O código vale 10 minutos.`
          : "E-mail funcional é o que a sua Força fornece. Enviamos um código para ele e a conta é liberada na hora. O endereço não aparece para outros membros."}
      </p>
      {noCodigo ? (
        <CodigoOTP
          valor={codigo}
          alterar={(valor) => {
            setCodigo(valor)
            setErro("")
            /* o sexto número já confere, sem precisar do botão */
            if (valor.length === 6 && valor !== codigo) void conferir(valor)
          }}
          erro={erro}
          disabled={ocupado}
        />
      ) : (
        <Campo
          id="verificacao-email"
          rotulo="E-mail funcional"
          ajuda="Terminado em fab.mil.br, eb.mil.br ou marinha.mil.br."
          erro={erro}
          className="gap-2"
        >
          <Entrada
            id="verificacao-email"
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="send"
            maxLength={254}
            value={email}
            disabled={ocupado}
            onChange={(evento) => {
              setEmail(evento.target.value)
              setErro("")
            }}
          />
        </Campo>
      )}
      {aviso !== "" && (
        <p role="status" className="text-corpo-p text-ok">
          {aviso}
        </p>
      )}
      <Botao
        type="submit"
        cheio
        carregando={ocupado}
        textoCarregando={noCodigo ? "Conferindo" : "Enviando"}
        disabled={ocupado || (noCodigo ? codigo.length !== 6 : email.trim() === "" || segundos > 0)}
      >
        {noCodigo
          ? "Confirmar código"
          : segundos > 0
            ? `Enviar código em ${textoDaEspera(segundos)}`
            : "Enviar código"}
      </Botao>
      {noCodigo && (
        <div className="flex flex-wrap justify-between gap-2">
          <Botao
            variante="texto"
            disabled={ocupado}
            onClick={() => {
              setPasso("email")
              aoMudarDePasso(false)
              setCodigo("")
              setErro("")
              setAviso("")
            }}
          >
            Trocar e-mail
          </Botao>
          <Botao
            variante="texto"
            disabled={ocupado || segundos > 0}
            onClick={() => void pedirCodigo()}
          >
            {segundos > 0 ? `Reenviar em ${textoDaEspera(segundos)}` : "Reenviar código"}
          </Botao>
        </div>
      )}
    </form>
  )
}
