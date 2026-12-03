import { type FormEvent, useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { Campo, Formulario } from "@/components/bivaque/campos"
import { Sobreposicao } from "@/components/bivaque/sobreposicao"
import { FalhaDaApi } from "@/lib/api/cliente"
import { pedirParaAssumirOuRemover, type TipoDoPedidoDeFicha } from "@/lib/dados/indicacoes"

/**
 * "É seu negócio? Assumir ou remover" (V1-004), em toda ficha pública. O pedido vai para a equipe
 * do Bivaque e a resposta é a mesma para qualquer ficha: a tela não diz se ela já tem responsável.
 */
function mensagemDoPedido(falha: unknown): string {
  if (falha instanceof FalhaDaApi) {
    if (falha.codigo === "limite" || falha.codigo === "recusado")
      return falha.mensagem ?? "Não foi possível enviar o pedido agora."
    if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
  }
  return "Não foi possível enviar o pedido agora. Tente de novo em instantes."
}

export function AssumirOuRemover({
  negocioId,
  nome,
  aoFechar,
}: {
  readonly negocioId: string
  readonly nome: string
  readonly aoFechar: () => void
}) {
  const [tipo, setTipo] = useState<TipoDoPedidoDeFicha>("assumir")
  const [contato, setContato] = useState("")
  const [mensagem, setMensagem] = useState("")
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const controle = useRef<AbortController | null>(null)
  useEffect(() => () => controle.current?.abort(), [])

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (controle.current !== null) return
    const aparado = contato.trim()
    if (aparado !== "" && (aparado.length < 3 || aparado.length > 120)) {
      setErro("O contato precisa ter de 3 a 120 caracteres.")
      return
    }
    const envio = new AbortController()
    controle.current = envio
    setEnviando(true)
    setErro(null)
    try {
      await pedirParaAssumirOuRemover(
        negocioId,
        { tipo, contato, mensagem },
        { signal: envio.signal },
      )
      if (!envio.signal.aborted) setEnviado(true)
    } catch (falha: unknown) {
      if (!envio.signal.aborted) setErro(mensagemDoPedido(falha))
    } finally {
      controle.current = null
      if (!envio.signal.aborted) setEnviando(false)
    }
  }

  return (
    <Sobreposicao
      id="dialogo"
      formato="dialogo"
      formulario
      titulo="É seu negócio?"
      descricao={`Peça para assumir ou remover a ficha de ${nome}.`}
      aoFechar={aoFechar}
    >
      {enviado ? (
        <div data-etapa="pedido-enviado" className="grid gap-3 px-1 pb-2">
          <b className="text-base">Recebemos o seu pedido</b>
          <p className="text-sm">A equipe do Bivaque confere e responde por aqui.</p>
          <div className="flex justify-end">
            <Botao onClick={aoFechar}>Fechar</Botao>
          </div>
        </div>
      ) : (
        <form onSubmit={(evento) => void enviar(evento)} aria-busy={enviando} noValidate>
          <Formulario>
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">O que você quer fazer?</legend>
              {(
                [
                  ["assumir", "Assumir a ficha", "Sou o responsável e quero cuidar dela."],
                  ["remover", "Remover a ficha", "Esta ficha não deve aparecer."],
                ] as const
              ).map(([valor, titulo, apoio]) => (
                <label
                  key={valor}
                  className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl px-3 py-2 ring-1 ring-(--outline-variant)"
                >
                  <input
                    type="radio"
                    name="tipo-do-pedido"
                    value={valor}
                    checked={tipo === valor}
                    onChange={() => setTipo(valor)}
                    className="mt-1"
                  />
                  <span className="grid">
                    <b className="text-sm">{titulo}</b>
                    <small className="text-[13px] text-(--on-surface-variant)">{apoio}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <Campo
              id="pedido-ficha-contato"
              rotulo="Contato para retorno (opcional)"
              valor={contato}
              aoMudar={setContato}
              maxLength={120}
              autoComplete="off"
              nota="Telefone ou e-mail para a equipe falar com você."
            />
            <Campo
              id="pedido-ficha-mensagem"
              rotulo="Mensagem (opcional)"
              area
              valor={mensagem}
              aoMudar={(valor) => setMensagem(valor.slice(0, 500))}
              nota={`${mensagem.length}/500 caracteres.`}
            />
            {erro === null ? null : (
              <p role="alert" className="text-sm text-(--destructive)">
                {erro}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Botao tom="texto" onClick={aoFechar} disabled={enviando}>
                Cancelar
              </Botao>
              <Botao type="submit" disabled={enviando}>
                {enviando ? "Enviando…" : "Enviar pedido"}
              </Botao>
            </div>
          </Formulario>
        </form>
      )}
    </Sobreposicao>
  )
}
