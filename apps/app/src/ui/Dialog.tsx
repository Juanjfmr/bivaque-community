import { AlertDialog } from "@base-ui/react/alert-dialog"
import type { ReactNode } from "react"

export type DialogProps = {
  aberto: boolean
  aoMudar: (aberto: boolean) => void
  titulo: string
  descricao: string
  /** Rótulo da ação que confirma, no verbo: "Apagar anúncio". */
  confirmar: string
  aoConfirmar: () => void
  /** `danger` para ação destrutiva. */
  tom?: "primary" | "danger"
  cancelar?: string
  children?: ReactNode
}

/** Confirmação modal (alertdialog): foco gerenciado, sem fechar por clique fora. */
export function Dialog({
  aberto,
  aoMudar,
  titulo,
  descricao,
  confirmar,
  aoConfirmar,
  tom = "primary",
  cancelar = "Cancelar",
  children,
}: DialogProps) {
  return (
    <AlertDialog.Root open={aberto} onOpenChange={aoMudar}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="bv-sheet__fundo" />
        <AlertDialog.Popup className="bv-dialog">
          <AlertDialog.Title className="bv-h2">{titulo}</AlertDialog.Title>
          <AlertDialog.Description className="bv-body bv-dialog__descricao">
            {descricao}
          </AlertDialog.Description>
          {children}
          <div className="bv-dialog__acoes">
            <AlertDialog.Close className="bv-button" data-variante="ghost" data-tamanho="md">
              <span className="bv-label">{cancelar}</span>
            </AlertDialog.Close>
            <button
              type="button"
              className="bv-button"
              data-variante={tom}
              data-tamanho="md"
              onClick={() => {
                aoConfirmar()
                aoMudar(false)
              }}
            >
              <span className="bv-label">{confirmar}</span>
            </button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
