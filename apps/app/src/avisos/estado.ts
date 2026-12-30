import { FalhaDaApi } from "@/lib/api/cliente"

export {
  acaoDePermissao,
  avisaComDados,
  escondeDadosPorPermissao,
  estadoDaFalha,
  intervaloDeAtualizacao,
  pausadaSemDado,
  telaDaLeitura,
} from "@/src/conversas/estado"

export type AcaoDosAvisos = "marcar" | "marcar-todas"

/** O que a pessoa lê quando marcar aviso falha; o servidor fala primeiro. */
export function mensagemDoAviso(falha: unknown, acao: AcaoDosAvisos): string {
  if (falha instanceof FalhaDaApi) {
    if (falha.codigo === "sem-sessao") {
      return "Sua sessão expirou. Entre de novo para continuar."
    }
    if (falha.codigo === "limite") return "Muitas tentativas seguidas. Espere um pouco."
    if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
    if (falha.mensagem !== null) return falha.mensagem
  }
  return acao === "marcar"
    ? "Não foi possível marcar como lido. Tente de novo."
    : "Não foi possível marcar todos como lidos. Tente de novo."
}
