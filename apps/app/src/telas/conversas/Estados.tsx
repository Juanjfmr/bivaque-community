import { Botao, Estado, TEXTOS } from "@/src/ds"

/** Consulta pausada sem cache: sem conexão, com tentativa manual. */
export function SemConexao({
  tentar,
  className,
}: {
  tentar: () => void
  className?: string | undefined
}) {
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

/** Falha de releitura com dados na tela: avisa sem apagar o que já está lá. */
export function AvisoDeFalha({
  texto,
  tentar,
  className,
}: {
  texto: string
  tentar: () => void
  className?: string | undefined
}) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-2 ${className ?? ""}`}
    >
      <p className="text-corpo-p text-fechado">{texto}</p>
      <Botao variante="texto" tamanho="p" onClick={tentar}>
        {TEXTOS.acoes.tentarDeNovo}
      </Botao>
    </div>
  )
}
