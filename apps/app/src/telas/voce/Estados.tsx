import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { Botao, Esqueleto, Estado } from "@/src/ds"
import {
  type AcaoQueFalha,
  mensagemDaFalha,
  saidaDePermissao,
  telaDaLeitura,
} from "@/src/voce/falha"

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

type ConsultaDaLista = Parameters<typeof telaDaLeitura>[0] & { refetch: () => unknown }

/** Os estados de leitura de uma lista do Você; `children` só aparece com dados. */
export function LeituraDaLista({
  consulta,
  acao,
  semPermissao,
  semDados,
  semReler,
  children,
}: {
  consulta: ConsultaDaLista
  acao: AcaoQueFalha
  semPermissao: string
  semDados: string
  semReler: string
  children: ReactNode
}) {
  const tela = telaDaLeitura(consulta)
  const tentar = () => void consulta.refetch()
  if (tela === "carregando") return <Esqueleto variante="cartao" />
  if (tela === "sem-permissao") {
    return <SemPermissaoDaSecao titulo={semPermissao} erro={consulta.error} acao={acao} />
  }
  if (tela === "sem-conexao") return <SemConexaoDaSecao tentar={tentar} />
  if (tela !== "dados") {
    return <FalhaDaSecao titulo={semDados} erro={consulta.error} acao={acao} tentar={tentar} />
  }
  return (
    <>
      {consulta.isError && <AvisoDeReleitura texto={semReler} tentar={tentar} />}
      {children}
    </>
  )
}

/** A próxima página de uma lista: Ver mais, ou o erro com nova tentativa. */
export function VerMais({
  consulta,
}: {
  consulta: Readonly<{
    hasNextPage: boolean
    isFetchingNextPage: boolean
    isFetchNextPageError: boolean
    fetchNextPage: () => unknown
  }>
}) {
  const erro = consulta.isFetchNextPageError
  if (!erro && !consulta.hasNextPage) return null
  return (
    <div role={erro ? "alert" : undefined} className="grid gap-1">
      {erro && (
        <p className="text-corpo-p text-fechado">Não foi possível carregar mais. Tente de novo.</p>
      )}
      <Botao
        variante="texto"
        cheio
        carregando={consulta.isFetchingNextPage}
        textoCarregando="Carregando"
        onClick={() => void consulta.fetchNextPage()}
      >
        {erro ? "Tentar de novo" : "Ver mais"}
      </Botao>
    </div>
  )
}
