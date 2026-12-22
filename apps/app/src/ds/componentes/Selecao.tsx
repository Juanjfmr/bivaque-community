import type { ComponentProps } from "react"
import { cn } from "../cn"
import { useLigacaoDoCampo } from "./Campo"
import { CLASSE_ENTRADA } from "./Entrada"

export type PropsSelecao = ComponentProps<"select">

/** Lista de opções nativa do aparelho (bairro, categoria, condição). */
export function Selecao({ className, children, ...props }: PropsSelecao) {
  const ligacao = useLigacaoDoCampo(props)
  return (
    <select {...props} {...ligacao} className={cn(CLASSE_ENTRADA, className)}>
      {children}
    </select>
  )
}
