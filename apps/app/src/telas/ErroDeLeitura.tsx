import { Estado, TEXTOS } from "@/src/ds"

function semConexao(erro: unknown): boolean {
  return (
    typeof erro === "object" && erro !== null && (erro as { codigo?: unknown }).codigo === "rede"
  )
}

/** Falha de leitura da sessão: "Tentar de novo"; sem rede, o aviso próprio. */
export function ErroDeLeitura({ erro, tentar }: { erro: unknown; tentar: () => void }) {
  const rede = semConexao(erro)
  return (
    <Estado
      tipo={rede ? "sem-conexao" : "erro"}
      titulo={rede ? TEXTOS.estados.semConexao : TEXTOS.estados.erro}
      descricao={rede ? TEXTOS.estados.semConexaoDetalhe : TEXTOS.estados.erroDetalhe}
      acao={TEXTOS.acoes.tentarDeNovo}
      onAcao={tentar}
      className="mx-auto max-w-2xl"
    />
  )
}
