import { useEffect } from "react"
import { Botao, FolhaCabecalho } from "@/src/ds"

/** Confirmação do pedido de ajuda: anuncia o envio e leva o foco para o Fechar. */
export function SucessoDaAjuda({
  descricao,
  onFechar,
}: {
  descricao: string
  onFechar: () => void
}) {
  useEffect(() => {
    document.getElementById("ajuda-fechar")?.focus()
  }, [])

  return (
    <div className="min-h-0 overflow-y-auto pb-6">
      <p role="status" aria-live="polite" className="sr-only">
        Mensagem enviada
      </p>
      <FolhaCabecalho titulo="Mensagem enviada" descricao={descricao} />
      <div className="px-6">
        <Botao id="ajuda-fechar" cheio arredondado="bloco" onClick={onFechar}>
          Fechar
        </Botao>
      </div>
    </div>
  )
}
