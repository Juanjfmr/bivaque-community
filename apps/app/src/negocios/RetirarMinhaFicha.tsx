import { useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { FalhaDaApi } from "@/lib/api/cliente"
import { retirarMinhaFicha } from "@/lib/dados/indicacoes"

/**
 * "Retirar minha ficha" (V1-004): só a conta que aceitou a indicação a vê. Em dois passos, porque
 * retirar apaga o nome e o telefone da cidade e impede que o mesmo número seja indicado de novo.
 * O servidor responde 404 igual para qualquer outra conta; a tela nem oferece o botão a ela.
 */
export function RetirarMinhaFicha({
  negocioId,
  aoRetirar,
}: {
  readonly negocioId: string
  readonly aoRetirar: () => void
}) {
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const controle = useRef<AbortController | null>(null)
  useEffect(() => () => controle.current?.abort(), [])

  async function retirar() {
    if (controle.current !== null) return
    const envio = new AbortController()
    controle.current = envio
    setEnviando(true)
    setErro(null)
    try {
      await retirarMinhaFicha(negocioId, { signal: envio.signal })
      if (!envio.signal.aborted) aoRetirar()
    } catch (falha: unknown) {
      if (envio.signal.aborted) return
      setErro(
        falha instanceof FalhaDaApi && falha.status === 404
          ? "Esta ficha não está mais disponível para retirar."
          : "Não foi possível retirar agora. Tente de novo.",
      )
    } finally {
      controle.current = null
      if (!envio.signal.aborted) setEnviando(false)
    }
  }

  return (
    <div data-bloco="retirar-minha-ficha" className="grid gap-3">
      <p className="text-sm text-(--on-surface-variant)">
        Você aceitou aparecer para a cidade. Pode retirar a ficha quando quiser: o seu nome e o seu
        telefone saem do Bivaque, e este número não poderá ser indicado de novo.
      </p>
      {erro === null ? null : (
        <p role="alert" className="text-sm text-(--destructive)">
          {erro}
        </p>
      )}
      {confirmando ? (
        <div className="flex flex-wrap gap-2">
          <Botao
            data-acao="confirmar-retirar-ficha"
            disabled={enviando}
            onClick={() => void retirar()}
          >
            {enviando ? "Retirando…" : "Retirar mesmo"}
          </Botao>
          <Botao tom="texto" disabled={enviando} onClick={() => setConfirmando(false)}>
            Cancelar
          </Botao>
        </div>
      ) : (
        <div>
          <Botao
            tom="contornado"
            icone="delete"
            data-acao="retirar-minha-ficha"
            onClick={() => setConfirmando(true)}
          >
            Retirar minha ficha
          </Botao>
        </div>
      )}
    </div>
  )
}
