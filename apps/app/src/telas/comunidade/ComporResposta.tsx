import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { responderPergunta } from "@/lib/dados/perguntas"
import { AreaDeTexto, BarraAcao, BotaoIcone, ErroDoCampo, useAvisos } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio, textoDepoisDoEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import { dicaDaResposta, LIMITES_DA_RESPOSTA, problemaDaResposta } from "@/src/perguntas/formulario"
import {
  acompanharRascunhoDeResposta,
  apagarRascunhoDeResposta,
  guardarRascunhoDeResposta,
  lerRascunhoDeResposta,
} from "@/src/perguntas/rascunhoResposta"
import { escopoDaConta } from "@/src/sessao/cache"

/**
 * A caixa de responder, presa embaixo: começa com uma linha e cresce com o texto.
 * Enter envia e Shift+Enter quebra a linha; falha mantém o texto e toque duplo não duplica.
 */
export function ComporResposta({
  perguntaId,
  aoEnviar,
}: {
  perguntaId: string
  /** as respostas já foram relidas: hora de mostrar a nova */
  aoEnviar?: () => void
}) {
  const cliente = useQueryClient()
  const escopo = escopoDaConta()
  const avisar = useAvisos()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "resposta", perguntaId))).current
  const [texto, setTexto] = useState(() => lerRascunhoDeResposta(cliente, escopo, perguntaId))
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")

  useEffect(() => {
    const parar = acompanharRascunhoDeResposta(cliente, escopo, perguntaId, () => setTexto(""))
    if (lerRascunhoDeResposta(cliente, escopo, perguntaId) === "") setTexto("")
    return parar
  }, [cliente, escopo, perguntaId])

  const mudarTexto = (valor: string) => {
    setTexto(valor)
    guardarRascunhoDeResposta(cliente, escopo, perguntaId, valor)
  }

  const bloqueado = problemaDaResposta(texto) !== null

  const enviar = () => {
    if (bloqueado || guarda.ocupado()) return
    const enviado = texto
    setErro("")
    setEnviando(true)
    void guarda
      .executar(() => responderPergunta(perguntaId, enviado.trim()))
      .then(async (resultado) => {
        setEnviando(false)
        setTexto((atual) => textoDepoisDoEnvio(atual, resultado, enviado))
        if (resultado.tipo === "enviado") {
          apagarRascunhoDeResposta(cliente, escopo, perguntaId, enviado)
          avisar({ texto: "Resposta enviada. Obrigado por ajudar." })
          await cliente.invalidateQueries({ queryKey: ["perguntas", escopo] })
          aoEnviar?.()
        } else if (resultado.tipo === "falha") {
          setErro(mensagemDaFalha(resultado.falha, "resposta"))
        }
      })
  }

  return (
    <BarraAcao rotulo="Responder" compacta>
      <div className="flex items-end gap-2">
        <AreaDeTexto
          id="resposta-texto"
          rows={1}
          cresce
          value={texto}
          maxLength={LIMITES_DA_RESPOSTA.maximo}
          onChange={(ev) => mudarTexto(ev.target.value)}
          onKeyDown={(ev) => {
            if (ev.key !== "Enter" || ev.shiftKey || ev.nativeEvent.isComposing) return
            ev.preventDefault()
            enviar()
          }}
          aria-label="Sua resposta"
          aria-describedby="resposta-dica"
          aria-invalid={erro !== "" ? true : undefined}
          enterKeyHint="send"
          placeholder="Responder com o que você conhece"
          className="max-h-32 min-h-12 flex-1 rounded-folha"
        />
        <BotaoIcone
          variante="principal"
          icone="send"
          preenchido
          rotulo="Enviar resposta"
          aria-describedby="resposta-dica"
          carregando={enviando}
          disabled={bloqueado}
          onClick={enviar}
          className="disabled:bg-card"
        />
      </div>
      <p id="resposta-dica" className="px-3 pt-1 text-legenda text-muted-foreground">
        {dicaDaResposta(texto)}
      </p>
      <ErroDoCampo className="px-3 pt-1">{erro}</ErroDoCampo>
    </BarraAcao>
  )
}
