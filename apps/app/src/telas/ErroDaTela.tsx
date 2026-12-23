import type { ErrorComponentProps } from "@tanstack/react-router"
import { Estado, TEXTOS } from "@/src/ds"

/** Limite de erro de cada tela: a falha de uma rota não derruba a moldura. */
export function ErroDaTela({ reset }: ErrorComponentProps) {
  return (
    <Estado
      tipo="erro"
      titulo={TEXTOS.estados.erro}
      descricao={TEXTOS.estados.erroDetalhe}
      acao={TEXTOS.acoes.tentarDeNovo}
      onAcao={reset}
      className="mx-auto max-w-2xl"
    />
  )
}
