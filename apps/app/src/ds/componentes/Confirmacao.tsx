import { AlertDialog } from "@base-ui/react/alert-dialog"
import { vibrar } from "../tokens/toque"
import { Botao } from "./Botao"

/** Confirmação de ação sem volta. O que tem volta não passa aqui: recebe aviso com Desfazer. */
export function Confirmacao({
  aberta,
  alterar,
  titulo,
  detalhe,
  aceitar,
  executar,
  manter = "Manter",
  perigo = true,
}: {
  aberta: boolean
  alterar: (v: boolean) => void
  titulo: string
  detalhe: string
  aceitar: string
  executar: () => void
  manter?: string
  perigo?: boolean
}) {
  return (
    <AlertDialog.Root open={aberta} onOpenChange={alterar}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="ds-veu z-60" />
        <AlertDialog.Viewport className="fixed inset-0 z-60 grid place-items-center p-4">
          <AlertDialog.Popup className="ds-dialogo grid w-full max-w-sm gap-4 rounded-folha bg-popover p-6 shadow-elevacao-3">
            <AlertDialog.Title className="text-titulo-3 wrap-break-word">
              {titulo}
            </AlertDialog.Title>
            <AlertDialog.Description className="text-corpo text-muted-foreground">
              {detalhe}
            </AlertDialog.Description>
            <div className="flex flex-wrap justify-end gap-2">
              <AlertDialog.Close render={<Botao variante="texto" />}>{manter}</AlertDialog.Close>
              <Botao
                variante={perigo ? "perigo" : "principal"}
                onClick={() => {
                  alterar(false)
                  vibrar(8)
                  executar()
                }}
              >
                {aceitar}
              </Botao>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
