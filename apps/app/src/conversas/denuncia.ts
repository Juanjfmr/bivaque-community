import { FalhaDaApi } from "@/lib/api/cliente"
import { EXPLICACAO_MAX, MOTIVOS_DA_DENUNCIA } from "@/lib/dados/denuncias"

/** O servidor só aceita esta lista fechada de motivos; o rótulo da folha é o da web. */
export const NOTA_MAXIMA = EXPLICACAO_MAX
const TEXTO_PADRAO = "Não foi possível enviar a denúncia. Tente de novo."
export const TEXTO_DA_DENUNCIA_ENVIADA = "Denúncia enviada para a moderação."
export const ROTULO_DENUNCIAR_ULTIMA_MENSAGEM = "Denunciar última mensagem"

/** Identifica a folha aberta: resultado atrasado só vale para a mesma folha e mensagem. */
export type FolhaDaDenuncia = Readonly<{ mensagemId: string; abertura: number }>

export function ehAFolhaAberta(atual: FolhaDaDenuncia | null, pedido: FolhaDaDenuncia): boolean {
  return (
    atual !== null && atual.abertura === pedido.abertura && atual.mensagemId === pedido.mensagemId
  )
}

export function motivoDaDenuncia(rotulo: string): string {
  return MOTIVOS_DA_DENUNCIA.find((item) => item.rotulo === rotulo)?.valor ?? "outro"
}

export type FalhaDaDenuncia = Readonly<{
  tipo: "repetida" | "outra"
  texto: string
}>

/**
 * Falha da denúncia de mensagem: 409 é "já denunciada" (o aviso anterior segue
 * em análise); o resto mantém a folha aberta e o texto já digitado.
 */
export function falhaDaDenuncia(falha: unknown): FalhaDaDenuncia {
  if (!(falha instanceof FalhaDaApi)) return { tipo: "outra", texto: TEXTO_PADRAO }
  if (falha.codigo === "sem-sessao") {
    return { tipo: "outra", texto: "Sua sessão expirou. Entre de novo para continuar." }
  }
  if (falha.codigo === "rede") {
    return { tipo: "outra", texto: "Sem conexão. Confira a internet e tente de novo." }
  }
  if (falha.codigo === "limite") {
    return { tipo: "outra", texto: "Muitas tentativas seguidas. Espere um pouco." }
  }
  if (falha.codigo === "conflito" || falha.motivoDoServidor === "ja-denunciado") {
    return {
      tipo: "repetida",
      texto: "Você já denunciou esta mensagem. A denúncia anterior segue em análise.",
    }
  }
  if (falha.codigo === "nao-encontrado" || falha.motivoDoServidor === "alvo-invalido") {
    return { tipo: "outra", texto: "Esta mensagem não está mais disponível." }
  }
  if (falha.codigo === "recusado" || falha.motivoDoServidor === "proprio-conteudo") {
    return {
      tipo: "outra",
      texto: falha.mensagem ?? "Sua conta não pode denunciar esta mensagem.",
    }
  }
  return { tipo: "outra", texto: falha.mensagem ?? TEXTO_PADRAO }
}
