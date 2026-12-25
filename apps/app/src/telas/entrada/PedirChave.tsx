import { Browser } from "@capacitor/browser"
import { Capacitor } from "@capacitor/core"
import { type ReactNode, useState } from "react"
import { Botao, ErroDoCampo } from "@/src/ds"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"

const MENSAGEM =
  "Oi! Quero entrar no Bivaque, o app das famílias militares. Entre com seu e-mail ou Google, confirme seu CPF, toque em Você e depois em Convidar familiar. Aí me mande a chave de oito caracteres?"

/** Quem é da família e chegou sem convite: a mensagem pronta serve também para o militar sem conta. */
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
  const acao = useAcaoDaEntrada(conectado)

  async function pedir() {
    const url = `https://wa.me/?text=${encodeURIComponent(MENSAGEM)}`
    if (Capacitor.isNativePlatform()) await Browser.open({ url })
    else window.open(url, "_blank", "noopener,noreferrer")
    setEnviado(true)
  }

  return (
    <MolduraDaEntrada
      passo="pedir"
      titulo={enviado ? "Agora é só esperar a chave" : "Peça a chave ao militar da família"}
      descricao={
        enviado
          ? "Quando ela chegar, volte aqui e digite."
          : "Só quem é militar pode convidar. A mensagem já está pronta."
      }
      voltar={acao.ocupado ? undefined : voltar}
    >
      <p className="rounded-folha rounded-tl-pequeno bg-card p-4 text-corpo text-pretty select-text">
        {MENSAGEM}
      </p>
      <ErroDoCampo>{acao.erro}</ErroDoCampo>
      <div className="grid gap-1">
        <Botao
          cheio
          tamanho="g"
          icone="forum"
          variante={enviado ? "tonal" : "principal"}
          disabled={acao.bloqueado}
          onClick={() => void acao.agir(pedir)}
        >
          {enviado ? "Mandar de novo" : "Mandar pelo WhatsApp"}
        </Botao>
        <Botao cheio variante="texto" onClick={tenho}>
          Já tenho a chave
        </Botao>
        {children}
      </div>
    </MolduraDaEntrada>
  )
}
