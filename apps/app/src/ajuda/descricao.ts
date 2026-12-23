import type { ResultadoDoPedidoDeAjuda } from "@/lib/dados/ajuda"
import type { Sessao } from "@/src/sessao/sessao"
import type { EstadoDaSessaoNaAjuda } from "./sessao"

/** Onde a resposta aparece de verdade em cada estado da sessão, na folha e no sucesso. */
export function descricaoDaAjuda(
  sessao: Sessao | undefined,
  estado: EstadoDaSessaoNaAjuda,
  exigeContato: boolean,
  resultado: ResultadoDoPedidoDeAjuda | null,
): string {
  if (resultado !== null) {
    if (resultado.tipo === "visitante") return "A resposta chega no contato que você deixou."
    if (sessao === undefined || sessao.estado === "entrada") {
      return "A resposta aparece em Suas mensagens, aqui na Ajuda."
    }
    return "A resposta chega nos seus avisos, aqui no app."
  }
  if (exigeContato) return "A resposta chega no contato que você deixar."
  if (estado === "desconhecida") {
    return "Se você já tem conta, a resposta aparece em Suas mensagens. Se não tem, deixe um contato para respondermos."
  }
  if (estado === "visitante") return "A resposta chega no contato que você deixar."
  if (sessao?.estado === "entrada") {
    return "A resposta aparece em Suas mensagens, aqui na Ajuda."
  }
  return "A resposta chega nos seus avisos, aqui no app."
}
