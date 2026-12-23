import { Estado, TEXTOS } from "@/src/ds"
import {
  type AcaoQueFalha,
  descricaoDaFalha,
  estadoDaFalha,
  mensagemDaFalha,
  servicoIndisponivel,
} from "@/src/negocios/falha"

/** Falha das telas de Negócios: sem permissão, 503, sem conexão ou erro comum, com nova tentativa. */
export function FalhaDeLeitura({
  erro,
  tentar,
  acao,
  tituloSemPermissao,
  className,
}: {
  erro: unknown
  tentar: () => void
  acao: AcaoQueFalha
  tituloSemPermissao: string
  className?: string
}) {
  const estado = estadoDaFalha(erro)
  const classe = className === undefined ? {} : { className }
  const tentarDeNovo = { acao: TEXTOS.acoes.tentarDeNovo, onAcao: tentar, ...classe }
  if (estado === "sem-permissao") {
    return (
      <Estado
        tipo="sem-permissao"
        titulo={tituloSemPermissao}
        descricao={mensagemDaFalha(erro, acao)}
        {...classe}
      />
    )
  }
  if (servicoIndisponivel(erro)) {
    return (
      <Estado
        tipo="erro"
        titulo="Serviço indisponível"
        descricao={descricaoDaFalha(erro)}
        {...tentarDeNovo}
      />
    )
  }
  if (estado === "sem-conexao") {
    return (
      <Estado
        tipo="sem-conexao"
        titulo={TEXTOS.estados.semConexao}
        descricao={descricaoDaFalha(erro)}
        {...tentarDeNovo}
      />
    )
  }
  return (
    <Estado
      tipo="erro"
      titulo={TEXTOS.estados.erro}
      descricao={descricaoDaFalha(erro)}
      {...tentarDeNovo}
    />
  )
}

/** Consulta pausada sem cache: sem conexão, com tentativa manual. */
export function SemConexao({ tentar, className }: { tentar: () => void; className?: string }) {
  return (
    <Estado
      tipo="sem-conexao"
      titulo={TEXTOS.estados.semConexao}
      descricao="Confira a internet e tente de novo."
      acao={TEXTOS.acoes.tentarDeNovo}
      onAcao={tentar}
      {...(className === undefined ? {} : { className })}
    />
  )
}
