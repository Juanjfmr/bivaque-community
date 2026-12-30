import { type KeyboardEvent, type ReactNode, useCallback, useId, useState } from "react"
import { cn } from "../cn"
import { Botao } from "../componentes/Botao"
import { ErroDoCampo } from "../componentes/Campo"
import type { NomeIcone } from "../componentes/Icon"

/** Enter leva ao próximo campo (e nunca envia sem intenção). */
export function proximoCampo(ev: KeyboardEvent<HTMLFormElement>) {
  if (ev.key !== "Enter" || ev.nativeEvent.isComposing || !(ev.target instanceof HTMLInputElement))
    return
  ev.preventDefault()
  const campos = Array.from(
    ev.currentTarget.querySelectorAll<HTMLElement>(
      "input:not([type=file]),select,textarea,button[type=submit]",
    ),
  )
  campos[campos.indexOf(ev.target) + 1]?.focus()
}

/** Rascunho salvo sozinho: cada mudança vai para `salvar`. */
export function useRascunho<T>(inicial: T | (() => T), salvar: (v: T) => void) {
  const [valor, setValor] = useState<T>(inicial)
  const alterar = useCallback(
    (p: Partial<T> | ((atual: T) => T)) => {
      setValor((atual) => {
        const novo = typeof p === "function" ? p(atual) : { ...atual, ...p }
        salvar(novo)
        return novo
      })
    },
    [salvar],
  )
  return [valor, alterar] as const
}

/** Rodapé fixo do formulário: diz por que o botão está desligado. */
export function RodapeFormulario({
  motivo,
  erro,
  dicaOffline = "Você está sem internet. Tente de novo quando ela voltar.",
  offline,
  rotulo,
  bloqueado,
  enviando,
  icone,
  className,
}: {
  motivo?: string
  /** a recusa do envio, sempre à vista junto do botão */
  erro?: string
  /** ainda falta algo, mesmo sem um aviso para mostrar */
  bloqueado?: boolean
  enviando?: boolean
  dicaOffline?: string
  offline?: boolean
  rotulo: string
  icone?: NomeIcone
  className?: string
}) {
  const ajuda = useId()
  return (
    <div
      className={cn(
        "shrink-0 border-t border-linha bg-popover px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]",
        className,
      )}
    >
      {erro !== undefined && erro !== "" && <ErroDoCampo className="mb-2">{erro}</ErroDoCampo>}
      <p
        id={ajuda}
        aria-live="polite"
        className="mb-2 text-center text-corpo-p text-muted-foreground empty:hidden"
      >
        {motivo || (offline ? dicaOffline : "")}
      </p>
      <Botao
        type="submit"
        cheio
        arredondado="bloco"
        disabled={!!motivo || bloqueado}
        carregando={enviando}
        aria-describedby={ajuda}
        icone={icone ?? (offline ? "cloud_off" : "send")}
      >
        {rotulo}
      </Botao>
    </div>
  )
}

/** Formulário padrão: rolagem interna, Enter vai ao próximo campo e rodapé fixo. */
export function Formulario({
  onSubmit,
  children,
  rodape,
  className,
}: {
  onSubmit: () => void
  children: ReactNode
  rodape?: ReactNode
  className?: string
}) {
  return (
    <form
      noValidate
      className={cn("flex min-h-0 flex-col", className)}
      onSubmit={(ev) => {
        ev.preventDefault()
        onSubmit()
      }}
      onKeyDown={proximoCampo}
    >
      <div className="sem-barra min-h-0 overflow-y-auto overscroll-contain pb-6">{children}</div>
      {rodape}
    </form>
  )
}
