import { Toast as BaseToast } from "@base-ui/react/toast"
import type { ReactNode } from "react"
import { Icon } from "./Icon"

/** Envolve a casca uma vez: um só sistema de aviso transitório no app. */
export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <BaseToast.Provider timeout={6000}>
      {children}
      <BaseToast.Portal>
        <BaseToast.Viewport className="bv-toasts">
          <Lista />
        </BaseToast.Viewport>
      </BaseToast.Portal>
    </BaseToast.Provider>
  )
}

function Lista() {
  const { toasts } = BaseToast.useToastManager()
  return toasts.map((aviso) => (
    <BaseToast.Root key={aviso.id} toast={aviso} className="bv-toast">
      <BaseToast.Content className="bv-toast__conteudo">
        {aviso.type === "erro" ? <Icon nome="erro" tamanho={20} /> : null}
        {aviso.type === "sucesso" ? <Icon nome="sucesso" tamanho={20} /> : null}
        <BaseToast.Title className="bv-body-sm bv-toast__titulo" />
        <BaseToast.Action className="bv-toast__acao bv-label" />
        <BaseToast.Close className="bv-icon-button bv-toast__fechar" aria-label="Fechar aviso">
          <Icon nome="fechar" tamanho={20} />
        </BaseToast.Close>
      </BaseToast.Content>
    </BaseToast.Root>
  ))
}

export type Aviso = {
  texto: string
  tipo?: "sucesso" | "erro" | "info"
  /** Desfazer: rótulo fixo, a função reverte a ação. */
  desfazer?: () => void
}

/** Mostra o resultado de uma ação do membro (até 6 s, com Desfazer opcional). */
export function useAvisos() {
  const gerente = BaseToast.useToastManager()
  return (aviso: Aviso) =>
    gerente.add({
      title: aviso.texto,
      type: aviso.tipo ?? "info",
      priority: aviso.tipo === "erro" ? "high" : "low",
      ...(aviso.desfazer ? { actionProps: { children: "Desfazer", onClick: aviso.desfazer } } : {}),
    })
}
