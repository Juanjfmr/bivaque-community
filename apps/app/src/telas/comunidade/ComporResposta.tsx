import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { responderPergunta } from "@/lib/dados/perguntas"
import { useBusca } from "@/src/busca/consulta"
import { termoAceito } from "@/src/busca/termo-url"
import {
  AreaDeTexto,
  AreaToque,
  BarraAcao,
  Botao,
  BotaoIcone,
  Chip,
  ErroDoCampo,
  Icon,
  TEXTOS,
  useAvisos,
} from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio, textoDepoisDoEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import { dicaDaResposta, LIMITES_DA_RESPOSTA } from "@/src/perguntas/formulario"
import {
  type NegocioEscolhido,
  podeEnviarResposta,
  textoDaResposta,
} from "@/src/perguntas/negocioDaResposta"
import {
  acompanharRascunhoDeResposta,
  apagarRascunhoDeResposta,
  guardarRascunhoDeResposta,
  lerRascunhoDeResposta,
} from "@/src/perguntas/rascunhoResposta"
import { falaDe, ultimaPalavra } from "@/src/perguntas/sugestoes"
import { useTextoParado } from "@/src/perguntas/useTextoParado"
import { escopoDaConta } from "@/src/sessao/cache"

/**
 * A caixa de responder, presa embaixo: começa com uma linha e cresce com o texto.
 * Enter envia e Shift+Enter quebra a linha; falha mantém o texto e toque duplo não duplica.
 */
export function ComporResposta({
  perguntaId,
  negocio,
  aoMudarNegocio,
  aoIndicar,
  aoEnviar,
}: {
  perguntaId: string
  /** o negócio que vai junto da resposta */
  negocio: NegocioEscolhido | null
  aoMudarNegocio: (negocio: NegocioEscolhido | null) => void
  /** abre a escolha do negócio */
  aoIndicar: () => void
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

  const bloqueado = !podeEnviarResposta(texto, negocio)
  const campo = () => document.getElementById("resposta-texto")?.focus()

  // Quem escreve o nome de um negócio pode citá-lo com um toque.
  const palavra = ultimaPalavra(useTextoParado(texto))
  const busca = useBusca(negocio === null ? (termoAceito(palavra) ?? "") : "")
  const sugeridos =
    negocio !== null || texto.trim() === ""
      ? []
      : (busca.data?.negocios ?? []).filter((item) => falaDe(item.nome, palavra)).slice(0, 3)

  const enviar = () => {
    if (bloqueado || guarda.ocupado()) return
    const enviado = texto
    setErro("")
    setEnviando(true)
    void guarda
      .executar(() =>
        responderPergunta(perguntaId, textoDaResposta(enviado, negocio), {
          negocioId: negocio?.id,
        }),
      )
      .then(async (resultado) => {
        setEnviando(false)
        setTexto((atual) => textoDepoisDoEnvio(atual, resultado, enviado))
        if (resultado.tipo === "enviado") {
          apagarRascunhoDeResposta(cliente, escopo, perguntaId, enviado)
          aoMudarNegocio(null)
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
      {negocio !== null ? (
        <AreaToque
          aria-label={`Tirar ${negocio.nome} da resposta`}
          onClick={() => {
            aoMudarNegocio(null)
            campo()
          }}
          className="my-1 flex min-h-12 w-fit max-w-full items-center gap-2 rounded-pilula bg-secondary px-4 text-corpo-p font-semibold text-secondary-foreground"
        >
          <Icon name="storefront" className="text-subtitulo" />
          <span className="truncate">{negocio.nome}</span>
          <Icon name="close" className="text-subtitulo" />
        </AreaToque>
      ) : (
        <div className="flex items-center gap-2 overflow-x-auto">
          <Botao variante="texto" icone="add_circle" onClick={aoIndicar}>
            {TEXTOS.acoes.indicarNegocio}
          </Botao>
          {sugeridos.map((item) => (
            <Chip
              key={item.id}
              claro
              aria-label={`Indicar ${item.nome}`}
              onClick={() => {
                aoMudarNegocio({ id: item.id, nome: item.nome })
                campo()
              }}
              className="max-w-52"
            >
              <span className="block truncate">{item.nome}</span>
            </Chip>
          ))}
        </div>
      )}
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
          placeholder={
            negocio === null ? "Responder com o que você conhece" : "Conte como foi, se quiser"
          }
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
