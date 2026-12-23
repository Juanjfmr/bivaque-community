import {
  enviarPedidoDeAjuda,
  type PedidoDeAjudaParaEnviar,
  type ResultadoDoPedidoDeAjuda,
} from "@/lib/dados/ajuda"
import type { GuardaDeEnvio } from "@/src/perguntas/envio"

export type ResultadoDoEnvioDeAjuda =
  | Readonly<{ tipo: "enviado"; valor: ResultadoDoPedidoDeAjuda }>
  | Readonly<{ tipo: "ignorado" }>
  | Readonly<{ tipo: "falha"; mensagem: string }>

/**
 * Um envio por vez pela trava comum: o segundo toque é ignorado, e a mesma
 * chave reenviada para o mesmo conteúdo não abre dois chamados.
 */
export async function tentarEnviarPedidoDeAjuda(opcoes: {
  guarda: GuardaDeEnvio
  pedido: PedidoDeAjudaParaEnviar
  mensagem: (falha: unknown) => string
}): Promise<ResultadoDoEnvioDeAjuda> {
  const resultado = await opcoes.guarda.executar(() => enviarPedidoDeAjuda(opcoes.pedido))
  if (resultado.tipo === "enviado") return { tipo: "enviado", valor: resultado.valor }
  if (resultado.tipo === "ignorado") return { tipo: "ignorado" }
  return { tipo: "falha", mensagem: opcoes.mensagem(resultado.falha) }
}
