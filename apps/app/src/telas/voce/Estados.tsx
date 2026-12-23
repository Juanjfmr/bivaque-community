import { useNavigate } from "@tanstack/react-router"
import { Botao, Estado } from "@/src/ds"
import { type AcaoQueFalha, mensagemDaFalha, saidaDePermissao } from "@/src/voce/falha"

const CAIXA = "rounded-folha bg-card"

/** Leitura sem conexão numa seção: explica e oferece tentar de novo. */
export function SemConexaoDaSecao({
  tentar,
  className = CAIXA,
}: {
  tentar: () => void
  className?: string
}) {
  return (
    <Estado
      tipo="sem-conexao"
      titulo="Sem conexão"
      descricao="Confira a internet e tente de novo."
      acao="Tentar de novo"
      onAcao={tentar}
      className={className}
    />
  )
}

/** Falha comum de leitura numa seção: a frase da ação e tentar de novo. */
export function FalhaDaSecao({
  titulo,
  erro,
  acao,
  tentar,
  className = CAIXA,
}: {
  titulo: string
  erro: unknown
  acao: AcaoQueFalha
  tentar: () => void
  className?: string
}) {
  return (
    <Estado
      tipo="erro"
      titulo={titulo}
      descricao={mensagemDaFalha(erro, acao)}
      acao="Tentar de novo"
      onAcao={tentar}
      className={className}
    />
  )
}

/** 401/403: explica e oferece uma saída real (entrar ou ir ao Início), sem repetir a mesma tela. */
export function SemPermissaoDaSecao({
  titulo,
  erro,
  acao,
  className = CAIXA,
}: {
  titulo: string
  erro: unknown
  acao: AcaoQueFalha
  className?: string
}) {
  const navegar = useNavigate()
  const saida = saidaDePermissao(erro)
  return (
    <Estado
      tipo="sem-permissao"
      titulo={titulo}
      descricao={mensagemDaFalha(erro, acao)}
      acao={saida.rotulo}
      onAcao={() => void navegar({ href: saida.caminho })}
      className={className}
    />
  )
}

/** Releitura que falhou com dados na tela: mantém o conteúdo e avisa com tentativa. */
export function AvisoDeReleitura({
  texto,
  tentar,
  className = "rounded-folha bg-card px-4 py-3",
}: {
  texto: string
  tentar: () => void
  className?: string
}) {
  return (
    <div role="alert" className={`flex flex-wrap items-center justify-between gap-2 ${className}`}>
      <p className="min-w-0 flex-[1_1_12rem] text-corpo-p text-fechado wrap-break-word">{texto}</p>
      <Botao variante="texto" tamanho="p" onClick={tentar}>
        Tentar de novo
      </Botao>
    </div>
  )
}
