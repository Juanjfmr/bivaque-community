import { type QueryClient, useQuery } from "@tanstack/react-query"
import {
  criarMinhaFicha,
  type DadosDaFicha,
  lerMinhaFicha,
  type MinhaFicha,
  type MinhaFichaLida,
  salvarMinhaFicha,
  salvarMinhaFichaDePrestador,
} from "@/lib/dados/negocios"
import {
  type AtendimentoDoNegocio,
  type ContaDoNegocio,
  lerAtendimento,
  lerContaDoNegocio,
} from "@/lib/dados/prestador"
import { gravarNaContaSeMesmoEscopo } from "@/src/voce/consulta"

/** F07 — leituras de "Meu negócio". A conta entra na chave: uma conta não lê o cache da outra. */
export function chaveDaMinhaFicha(escopo: string) {
  return ["meu-negocio", escopo, "ficha"] as const
}
export function chaveDaContaDoNegocio(escopo: string) {
  return ["meu-negocio", escopo, "conta"] as const
}
export function chaveDoAtendimento(escopo: string) {
  return ["meu-negocio", escopo, "atendimento"] as const
}

export function useMinhaFicha(escopo: string, habilitado = true) {
  return useQuery({
    queryKey: chaveDaMinhaFicha(escopo),
    queryFn: ({ signal }) => lerMinhaFicha({ signal }),
    enabled: habilitado,
    retry: false,
  })
}

export function useContaDoNegocio(escopo: string, habilitado: boolean) {
  return useQuery({
    queryKey: chaveDaContaDoNegocio(escopo),
    queryFn: ({ signal }) => lerContaDoNegocio({ signal }),
    enabled: habilitado,
    retry: false,
  })
}

export function useAtendimentoDoNegocio(escopo: string, habilitado: boolean) {
  return useQuery({
    queryKey: chaveDoAtendimento(escopo),
    queryFn: ({ signal }) => lerAtendimento({ signal }),
    enabled: habilitado,
    retry: false,
  })
}

type Cliente = Pick<QueryClient, "setQueryData">

/** A ficha que o servidor devolveu substitui a do cache (o resto da leitura fica). */
export function guardarFichaNoCache(cliente: Cliente, escopo: string, ficha: MinhaFicha): void {
  cliente.setQueryData<MinhaFichaLida>(chaveDaMinhaFicha(escopo), (atual) =>
    atual === undefined ? atual : { ...atual, ficha },
  )
}

/** Mescla só o campo mudado sobre a ficha atual do cache (nunca a cópia antiga da tela). */
export function atualizarFichaNoCache(
  cliente: Cliente,
  escopo: string,
  mudar: (ficha: MinhaFicha) => MinhaFicha,
): void {
  cliente.setQueryData<MinhaFichaLida>(chaveDaMinhaFicha(escopo), (atual) =>
    atual === undefined || atual.ficha === null ? atual : { ...atual, ficha: mudar(atual.ficha) },
  )
}

export function lerFichaDoCache(cliente: Pick<QueryClient, "getQueryData">, escopo: string) {
  return cliente.getQueryData<MinhaFichaLida>(chaveDaMinhaFicha(escopo))?.ficha ?? undefined
}

export function guardarContaNoCache(cliente: Cliente, escopo: string, conta: ContaDoNegocio): void {
  gravarNaContaSeMesmoEscopo(cliente, escopo, chaveDaContaDoNegocio(escopo), conta)
}

export function guardarAtendimentoNoCache(
  cliente: Cliente,
  escopo: string,
  atendimento: AtendimentoDoNegocio,
): void {
  gravarNaContaSeMesmoEscopo(cliente, escopo, chaveDoAtendimento(escopo), atendimento)
}

/**
 * Grava a ficha base pela porta certa: conta de prestador grava pela ficha
 * dele (inclusive ao criar); membro cria e edita pelos RPCs da rota de negócio.
 */
export function salvarFichaBase(
  tipoDaConta: "membro" | "prestador",
  dados: DadosDaFicha,
): Promise<MinhaFicha> {
  return tipoDaConta === "prestador" ? salvarMinhaFichaDePrestador(dados) : salvarMinhaFicha(dados)
}

export function criarFichaBase(
  tipoDaConta: "membro" | "prestador",
  dados: DadosDaFicha,
): Promise<MinhaFicha> {
  return tipoDaConta === "prestador" ? salvarMinhaFichaDePrestador(dados) : criarMinhaFicha(dados)
}
