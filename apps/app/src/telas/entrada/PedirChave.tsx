import { Browser } from "@capacitor/browser"
import { Capacitor } from "@capacitor/core"
import { type ReactNode, useState } from "react"
import { Botao, Campo, Entrada } from "@/src/ds"
import { mensagemDoPedidoDeConvite } from "@/src/entrada/pedido-de-convite"
import { emailDeConviteValido } from "@/src/voce/familia"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"

/**
 * Quem é da família e chegou sem convite. O militar convida pelo e-mail do familiar e não vê a
 * chave: ela chega só no e-mail convidado. Por isso a mensagem leva o endereço, que vive só aqui.
 */
export function PedirChave({
  conectado,
  tenho,
  voltar,
  children,
}: {
  conectado: boolean
  tenho: () => void
  voltar: () => void
  children?: ReactNode
}) {
  const [enviado, setEnviado] = useState(false)
  const [email, setEmail] = useState("")
  const acao = useAcaoDaEntrada(conectado)

  async function pedir() {
    const url = `https://wa.me/?text=${encodeURIComponent(mensagemDoPedidoDeConvite(email))}`
    if (Capacitor.isNativePlatform()) await Browser.open({ url })
    else window.open(url, "_blank", "noopener,noreferrer")
    setEnviado(true)
  }

  return (
    <MolduraDaEntrada
      passo="pedir"
      titulo={enviado ? "Agora é só esperar o convite" : "Peça o convite ao militar da família"}
      descricao={
        enviado
          ? "A chave chega no seu e-mail, não no do militar. Volte aqui e digite."
          : "Ele convida pelo seu e-mail, e a chave chega para você. A mensagem já está pronta."
      }
      voltar={acao.ocupado ? undefined : voltar}
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          if (!emailDeConviteValido(email)) {
            acao.setErro("Informe um e-mail válido.")
            return
          }
          void acao.agir(pedir)
        }}
      >
        <Campo
          id="pedir-email"
          rotulo="Seu e-mail"
          ajuda="Entre no Bivaque com este mesmo e-mail."
          erro={acao.erro}
        >
          <Entrada
            id="pedir-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="nome@exemplo.com"
            value={email}
            disabled={acao.ocupado}
            onChange={(evento) => {
              setEmail(evento.target.value)
              acao.setErro("")
            }}
          />
        </Campo>
        <p className="rounded-folha rounded-tl-pequeno bg-card p-4 text-corpo text-pretty wrap-anywhere whitespace-pre-line select-text">
          {mensagemDoPedidoDeConvite(email)}
        </p>
        <Botao
          type="submit"
          cheio
          tamanho="g"
          icone="forum"
          variante={enviado ? "tonal" : "principal"}
          disabled={acao.bloqueado}
        >
          {enviado ? "Mandar de novo" : "Mandar pelo WhatsApp"}
        </Botao>
      </form>
      <div className="grid gap-1">
        <Botao cheio variante="texto" onClick={tenho}>
          Já tenho a chave
        </Botao>
        {children}
      </div>
    </MolduraDaEntrada>
  )
}
