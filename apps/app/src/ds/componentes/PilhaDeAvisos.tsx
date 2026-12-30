import { Toast } from "@base-ui/react/toast"
import { Icon, type NomeIcone } from "./Icon"

const ICONE: Readonly<Record<string, NomeIcone>> = {
  sucesso: "check_circle",
  erro: "cancel",
  info: "info",
}

/** A pilha visual dos avisos entra tarde; o provedor síncrono não perde os já disparados. */
export function PilhaDeAvisos() {
  const { toasts, close } = Toast.useToastManager()
  return (
    <Toast.Portal>
      <Toast.Viewport className="fixed inset-x-3 bottom-[max(calc(max(var(--bv-altura-barra,0px),var(--bv-altura-acao,0px))+0.5rem),env(safe-area-inset-bottom),1rem)] z-70 mx-auto flex max-w-md flex-col-reverse gap-2">
        {toasts.map((t) => (
          <Toast.Root
            key={t.id}
            toast={t}
            swipeDirection="down"
            className="ds-aviso ds-escuro rounded-medio bg-foreground text-background shadow-elevacao-2"
          >
            <Toast.Content className="flex min-h-12 flex-wrap items-center justify-end gap-2 pr-1 pl-4 text-corpo-p">
              <Icon name={ICONE[t.type ?? "info"] ?? "info"} className="text-subtitulo" />
              <Toast.Title className="min-w-0 flex-[1_1_8rem] py-2 font-medium wrap-break-word" />
              <Toast.Action
                className="toque min-h-12 flex-none rounded-pequeno px-3 font-semibold text-ceu"
                onClick={() => close(t.id)}
              />
              <Toast.Close
                aria-label="Fechar aviso"
                className="toque grid size-12 flex-none place-items-center rounded-pilula"
              >
                <Icon name="close" />
              </Toast.Close>
            </Toast.Content>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  )
}
