import { type ComponentProps, useCallback, useLayoutEffect, useRef } from "react"
import { cn } from "../cn"
import { useLigacaoDoCampo } from "./Campo"
import { CLASSE_ENTRADA } from "./Entrada"

export type PropsAreaDeTexto = Omit<ComponentProps<"textarea">, "ref"> & {
  /** cresce com o conteúdo até 224 px */
  cresce?: boolean | undefined
}

/** Texto longo de pergunta, resposta ou descrição. */
export function AreaDeTexto({ className, cresce, onInput, value, ...props }: PropsAreaDeTexto) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const ligacao = useLigacaoDoCampo(props)
  const ajustar = useCallback(() => {
    const el = ref.current
    if (!el || !cresce) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 224)}px`
  }, [cresce])
  // biome-ignore lint/correctness/useExhaustiveDependencies: reajusta quando o texto muda por fora
  useLayoutEffect(ajustar, [value, ajustar])
  return (
    <textarea
      {...props}
      {...ligacao}
      ref={ref}
      value={value}
      onInput={(ev) => {
        ajustar()
        onInput?.(ev)
      }}
      className={cn(
        CLASSE_ENTRADA,
        "h-auto min-h-24 py-3",
        cresce && "resize-none overflow-y-auto",
        className,
      )}
    />
  )
}
