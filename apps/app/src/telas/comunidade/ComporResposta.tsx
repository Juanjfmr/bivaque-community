import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { responderPergunta } from "@/lib/dados/perguntas"
import { AreaDeTexto, Botao, Campo, useAvisos } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio, textoDepoisDoEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import { LIMITES_DA_RESPOSTA, problemaDaResposta } from "@/src/perguntas/formulario"
import {
  acompanharRascunhoDeResposta,
  apagarRascunhoDeResposta,
  guardarRascunhoDeResposta,
  lerRascunhoDeResposta,
} from "@/src/perguntas/rascunhoResposta"
import { escopoDaConta } from "@/src/sessao/cache"

/** Responder à pergunta: 5 a 2000 caracteres; falha mantém o texto, toque duplo não duplica. */
export function ComporResposta({ perguntaId }: { perguntaId: string }) {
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

  const problema = texto.trim() === "" ? null : problemaDaResposta(texto)
  const bloqueado = texto.trim() === "" || problema !== null

  const enviar = () => {
    if (bloqueado || guarda.ocupado()) return
    const enviado = texto
    setErro("")
    setEnviando(true)
    void guarda
      .executar(() => responderPergunta(perguntaId, enviado.trim()))
      .then((resultado) => {
        setEnviando(false)
        setTexto((atual) => textoDepoisDoEnvio(atual, resultado, enviado))
        if (resultado.tipo === "enviado") {
          apagarRascunhoDeResposta(cliente, escopo, perguntaId, enviado)
          avisar({ texto: "Resposta enviada." })
          void cliente.invalidateQueries({ queryKey: ["perguntas", escopo] })
        } else if (resultado.tipo === "falha") {
          setErro(mensagemDaFalha(resultado.falha, "resposta"))
        }
      })
  }

  return (
    <section aria-label="Responder" className="mt-6 border-t border-linha px-4 pt-4">
      <Campo
        id="resposta-texto"
        rotulo="Sua resposta"
        ajuda={`De ${LIMITES_DA_RESPOSTA.minimo} a ${LIMITES_DA_RESPOSTA.maximo} caracteres.`}
        erro={erro !== "" ? erro : (problema ?? undefined)}
        contador={texto !== "" ? `${texto.length}/${LIMITES_DA_RESPOSTA.maximo}` : undefined}
      >
        <AreaDeTexto
          value={texto}
          maxLength={LIMITES_DA_RESPOSTA.maximo}
          onChange={(ev) => mudarTexto(ev.target.value)}
          placeholder="Responda com o que você conhece"
          className="min-h-20"
        />
      </Campo>
      <div className="mt-3 flex justify-end">
        <Botao icone="send" carregando={enviando} disabled={bloqueado} onClick={enviar}>
          Responder
        </Botao>
      </div>
    </section>
  )
}
