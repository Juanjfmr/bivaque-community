import type { ErrorComponentProps } from "@tanstack/react-router"
import { Estado, TEXTOS_DO_MOLDE } from "@/src/ds"
import { ehErroSemConexao } from "@/src/navegacao/preguicoso"

/** Limite de erro de cada tela: a falha de uma rota não derruba a moldura. */
export function ErroDaTela({ error, reset }: ErrorComponentProps) {
  if (ehErroSemConexao(error)) {
    return (
      <Estado
        tipo="sem-conexao"
        titulo={TEXTOS_DO_MOLDE.estados.semConexao}
        descricao={TEXTOS_DO_MOLDE.estados.semConexaoDetalhe}
        acao={TEXTOS_DO_MOLDE.acoes.tentarDeNovo}
        onAcao={reset}
        className="mx-auto max-w-2xl"
      />
    )
  }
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
