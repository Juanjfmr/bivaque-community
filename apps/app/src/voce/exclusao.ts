import { FalhaDaApi } from "@/lib/api/cliente"
import type { PedidoDeExclusao } from "@/lib/dados/voce"
import type { GuardaDeEnvio } from "@/src/perguntas/envio"

/** A palavra do desenho aprovado do app: confirmar a exclusão é digitá-la inteira. */
export const PALAVRA_DA_EXCLUSAO = "APAGAR"

/** Confirmação por palavra: vazia, torta ou outra palavra cancela o pedido. */
export function palavraConfirmaExclusao(valor: string): boolean {
  return valor.trim().toLocaleUpperCase("pt-BR") === PALAVRA_DA_EXCLUSAO
}

/**
 * Chave da tela de exclusão pelo escopo real da sessão: trocar de conta remonta
 * e limpa o estado; a sessão encerrada pela exclusão mantém o último escopo
 * para o comprovante continuar na tela.
 */
export function chaveDaTelaDeExclusao(
  escopoDaSessao: string | null,
  ultimoEscopo: string | null,
): string {
  return escopoDaSessao ?? ultimoEscopo ?? "visitante"
}

/** Rede, 5xx ou 401 depois de envio incerto: não se sabe se o pedido ficou registrado. */
export function falhaIncertaNaExclusao(falha: unknown, incertoAnterior: boolean): boolean {
  if (!(falha instanceof FalhaDaApi)) return false
  if (falha.codigo === "rede" || falha.codigo === "indisponivel" || falha.status >= 500) return true
  return falha.codigo === "sem-sessao" && incertoAnterior
}

export type ResultadoDaExclusao =
  | Readonly<{ tipo: "cancelada" }>
  | Readonly<{ tipo: "ignorada" }>
  | Readonly<{ tipo: "registrada"; pedido: PedidoDeExclusao }>
  | Readonly<{ tipo: "falha"; mensagem: string; incerta: boolean }>

/**
 * Pede a exclusão só com a confirmação digitada e uma chamada em curso. O
 * toque repetido é ignorado; a palavra errada é "cancelada", sem chamar nada.
 */
export async function pedirExclusaoComGuarda(opcoes: {
  guarda: GuardaDeEnvio
  palavra: string
  incertoAnterior?: boolean
  pedir: () => Promise<PedidoDeExclusao>
  mensagem: (falha: unknown, incerta: boolean) => string
}): Promise<ResultadoDaExclusao> {
  if (!palavraConfirmaExclusao(opcoes.palavra)) return { tipo: "cancelada" }
  const resultado = await opcoes.guarda.executar(() => opcoes.pedir())
  if (resultado.tipo === "enviado") return { tipo: "registrada", pedido: resultado.valor }
  if (resultado.tipo === "ignorado") return { tipo: "ignorada" }
  const incerta = falhaIncertaNaExclusao(resultado.falha, opcoes.incertoAnterior ?? false)
  return { tipo: "falha", mensagem: opcoes.mensagem(resultado.falha, incerta), incerta }
}
