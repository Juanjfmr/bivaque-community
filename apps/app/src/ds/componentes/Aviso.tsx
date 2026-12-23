import { Toast } from "@base-ui/react/toast"
import { type ReactNode, useCallback } from "react"
import { Icon, type NomeIcone } from "./Icon"

/* Aviso rápido (snackbar): faixa escura de ponta a ponta, ação em Céu. Passar o mouse ou focar pausa.
   O Desfazer é oferecido para toda ação reversível. */

export type TipoAviso = "sucesso" | "erro" | "info"
export type NovoAviso = {
  texto: string
  tipo?: TipoAviso
  desfazer?: () => void
}

const ICONE: Record<TipoAviso, NomeIcone> = {
  sucesso: "check_circle",
  erro: "cancel",
  info: "info",
}

/** Traduz o pedido da tela para o que o gerente de avisos entende. */
export function montarAviso({ texto, tipo = "sucesso", desfazer }: NovoAviso) {
  return {
    title: texto,
    type: tipo,
    priority: tipo === "erro" ? ("high" as const) : ("low" as const),
    ...(desfazer ? { actionProps: { children: "Desfazer", onClick: desfazer } } : {}),
  }
}

function Pilha() {
  const { toasts, close } = Toast.useToastManager()
  return (
    <Toast.Portal>
      <Toast.Viewport className="fixed inset-x-3 bottom-[max(calc(var(--bv-altura-barra,0px)+0.5rem),env(safe-area-inset-bottom),1rem)] z-70 mx-auto flex max-w-md flex-col-reverse gap-2">
        {toasts.map((t) => (
          <Toast.Root
            key={t.id}
            toast={t}
            swipeDirection="down"
            className="ds-aviso ds-escuro rounded-medio bg-foreground text-background shadow-elevacao-2"
          >
            <Toast.Content className="flex min-h-12 flex-wrap items-center justify-end gap-2 pr-1 pl-4 text-corpo-p">
              <Icon name={ICONE[(t.type as TipoAviso) ?? "info"]} className="text-subtitulo" />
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

/** Envolve o app uma vez; `useAvisos()` dispara. */
export function ProvedorDeAvisos({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider timeout={6000}>
      {children}
      <Pilha />
    </Toast.Provider>
  )
}

export function useAvisos() {
  /* o gerente muda a cada aviso; `add` não. Assim `avisar` mantém a identidade */
  const { add } = Toast.useToastManager()
  return useCallback((aviso: NovoAviso) => add(montarAviso(aviso)), [add])
}
