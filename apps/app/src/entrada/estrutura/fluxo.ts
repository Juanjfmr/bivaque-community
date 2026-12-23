/**
 * F01 enxuto (ADR-20261122 / ENTRA-001): quatro passos — conta, vínculo,
 * cidade e grupos — mais o fim. A ordem é configuração, não código espalhado
 * pelas telas. O rascunho do servidor muda para a versão 3; a leitura converte
 * a versão 2 por equivalência e a escrita continua recusando outra versão.
 * O núcleo comum fica em `base.ts`; aqui ficam as regras usadas pelas telas.
 */

import { FLUXO_F01, type IdDaEtapa, type Progresso, type Verificacao } from "./base"

export type {
  DefinicaoDaEtapa,
  IdDaEtapa,
  IdDaEtapaLegado,
  Momento,
  Progresso,
  Verificacao,
  Via,
} from "./base"
export {
  etapaDaVersao2,
  etapaValida,
  FLUXO_F01,
  progressoInicial,
  VERSAO_DO_FLUXO,
} from "./base"

/** Flags da prévia. Negócio fica fora do onboarding (decisão de 01/11). */
export type Flags = { negocioNosPrimeirosPassos: boolean }
export const FLAGS_PADRAO: Flags = { negocioNosPrimeirosPassos: true }

function definicao(id: IdDaEtapa): {
  id: IdDaEtapa
  noProgresso: boolean
  permiteVoltar: boolean
  quando?: (p: Progresso) => boolean
} {
  const achada = FLUXO_F01.find((etapa) => etapa.id === id)
  if (achada === undefined) throw new Error(`Etapa fora do fluxo: ${id}`)
  return achada
}

function existe(
  etapa: {
    quando?: (p: Progresso) => boolean
  },
  p: Progresso,
): boolean {
  return etapa.quando === undefined || etapa.quando(p)
}

/** O caminho que vale para este progresso, na ordem da configuração. */
export function caminho(p: Progresso): readonly IdDaEtapa[] {
  return FLUXO_F01.filter((etapa) => existe(etapa, p)).map((etapa) => etapa.id)
}

/** A próxima etapa existente depois da atual. */
export function proximaEtapa(p: Progresso): IdDaEtapa {
  const daqui = FLUXO_F01.findIndex((etapa) => etapa.id === p.etapa)
  for (const etapa of FLUXO_F01.slice(daqui + 1)) {
    if (existe(etapa, p)) return etapa.id
  }
  return "inicio"
}

/** Conclui a etapa atual com as mudanças que ela produziu e avança. */
export function concluir(p: Progresso, mudancas: Partial<Progresso> = {}): Progresso {
  const atualizado: Progresso = { ...p, ...mudancas }
  const concluidas = atualizado.concluidas.includes(p.etapa)
    ? atualizado.concluidas
    : [...atualizado.concluidas, p.etapa]
  const comConclusao = { ...atualizado, concluidas }
  const explicita = mudancas.etapa !== undefined
  return { ...comConclusao, etapa: explicita ? atualizado.etapa : proximaEtapa(comConclusao) }
}

/** A etapa anterior que a pessoa pode rever, ou `null` se a atual não volta. */
export function etapaAnterior(p: Progresso): IdDaEtapa | null {
  if (!definicao(p.etapa).permiteVoltar) return null
  const lista = caminho(p)
  const posicao = lista.indexOf(p.etapa)
  return posicao > 0 ? (lista[posicao - 1] ?? null) : null
}

export function voltar(p: Progresso): Progresso {
  const anterior = etapaAnterior(p)
  return anterior === null ? p : { ...p, etapa: anterior }
}

/** Fração concluída da barra única de progresso, de 0 a 1. */
export function fracaoDoProgresso(p: Progresso): number | null {
  const contadas = caminho(p).filter((id) => definicao(id).noProgresso)
  const posicao = contadas.indexOf(p.etapa)
  if (posicao === -1) return null
  return (posicao + 1) / (contadas.length + 1)
}

/** Atualiza o resultado da consulta; a animação da tela é só visual. */
export function receberVerificacao(p: Progresso, resultado: Verificacao): Progresso {
  return { ...p, verificacao: resultado }
}

/** Contagem pública da cidade: abaixo do mínimo não aparece; acima, em faixas. */
export const MINIMO_PARA_EXIBIR = 10
const FAIXAS = [10, 25, 50, 100, 250, 500, 1000, 5000] as const

export function contagemPublica(total: number, minimo = MINIMO_PARA_EXIBIR): string | null {
  if (!Number.isFinite(total) || total < minimo) return null
  let faixa: number = minimo
  for (const limite of FAIXAS) if (total >= limite && limite >= minimo) faixa = limite
  return `mais de ${faixa.toLocaleString("pt-BR")}`
}

/** Validação local do CPF (dígitos verificadores), antes de qualquer consulta. */
export function cpfValido(entrada: string): boolean {
  const digitos = entrada.replace(/\D/g, "")
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) return false
  const numeros = [...digitos].map(Number)
  const verificador = (tamanho: number): number => {
    let soma = 0
    for (let i = 0; i < tamanho; i++) soma += (numeros[i] ?? 0) * (tamanho + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return verificador(9) === numeros[9] && verificador(10) === numeros[10]
}

export function mascararCpf(entrada: string): string {
  const d = entrada.replace(/\D/g, "").slice(0, 11)
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2")
}

export function mascararEmail(email: string): string {
  const [usuario = "", dominio = ""] = email.trim().split("@")
  return `${usuario.slice(0, 1)}***@${dominio}`
}
