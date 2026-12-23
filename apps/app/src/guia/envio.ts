import type { QueryClient } from "@tanstack/react-query"
import type { GuardaDeEnvio } from "@/src/perguntas/envio"
import { chaveDasCorrecoes, chaveDosSalvos, chaveDoVerbete } from "./consulta"
import { type AcaoQueFalha, mensagemDaFalha } from "./falha"

export type TentativaNoGuia =
  | Readonly<{ tipo: "enviado" }>
  | Readonly<{ tipo: "ignorado" }>
  | Readonly<{ tipo: "falha"; mensagem: string }>

/**
 * Um envio por vez nos formulários do Guia: o toque repetido enquanto o
 * primeiro está em curso é ignorado, e a falha nunca apaga o que foi digitado
 * (quem chama só limpa os campos quando `enviado` chega).
 */
export async function tentarEnviarNoGuia(opcoes: {
  guarda: GuardaDeEnvio
  acao: Extract<AcaoQueFalha, "lugar" | "atualizar">
  executar: () => Promise<unknown>
}): Promise<TentativaNoGuia> {
  const resultado = await opcoes.guarda.executar(opcoes.executar)
  if (resultado.tipo === "enviado") return { tipo: "enviado" }
  if (resultado.tipo === "ignorado") return { tipo: "ignorado" }
  return { tipo: "falha", mensagem: mensagemDaFalha(resultado.falha, opcoes.acao) }
}

/** Em todo sucesso: relê "Minhas sugestões" e o verbete; a lista também, para lugar novo. */
export function invalidarAposEnvioNoGuia(
  cliente: Pick<QueryClient, "invalidateQueries">,
  escopo: string,
  tipo: "lugar" | "atualizacao",
  id?: string,
): void {
  if (tipo === "atualizacao" && id !== undefined) {
    void cliente.invalidateQueries({ queryKey: chaveDasCorrecoes(escopo, id) })
    void cliente.invalidateQueries({ queryKey: chaveDoVerbete(escopo, id) })
    return
  }
  void cliente.invalidateQueries({ queryKey: ["guia", escopo, "lista"] })
  void cliente.invalidateQueries({ queryKey: chaveDosSalvos(escopo) })
}
