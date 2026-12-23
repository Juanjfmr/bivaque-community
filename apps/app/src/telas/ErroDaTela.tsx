import type { ErrorComponentProps } from "@tanstack/react-router"
import { Estado, TEXTOS_DO_MOLDE } from "@/src/ds"

/** Limite de erro de cada tela: a falha de uma rota não derruba a moldura. */
export function ErroDaTela({ reset }: ErrorComponentProps) {
  return (
    <Estado
      tipo="erro"
      titulo={TEXTOS_DO_MOLDE.estados.erro}
      descricao={TEXTOS_DO_MOLDE.estados.erroDetalhe}
      acao={TEXTOS_DO_MOLDE.acoes.tentarDeNovo}
      onAcao={reset}
      className="mx-auto max-w-2xl"
    />
  )
}
