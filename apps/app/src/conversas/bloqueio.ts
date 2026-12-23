import type { QueryClient } from "@tanstack/react-query"
import type { NovoAviso } from "@/src/ds"
import type { ResultadoDoEnvio } from "@/src/perguntas/envio"
import { chaveDosBloqueios } from "./consulta"
import { mensagemDaFalha } from "./estado"

/**
 * Fim do bloqueio ou desbloqueio: o aviso de sucesso ou falha e a invalidação
 * da lista de bloqueios valem mesmo que a pessoa já tenha saído da conversa.
 */
export function concluirBloqueio(opcoes: {
  resultado: ResultadoDoEnvio<unknown>
  acao: "bloquear" | "desbloquear"
  nome: string
  cliente: Pick<QueryClient, "invalidateQueries">
  escopo: string
  avisar: (aviso: NovoAviso) => void
}): void {
  const { resultado, acao, nome, cliente, escopo, avisar } = opcoes
  if (resultado.tipo === "enviado") {
    void cliente.invalidateQueries({ queryKey: chaveDosBloqueios(escopo) })
    avisar({
      texto:
        acao === "bloquear"
          ? `Você bloqueou ${nome}. A conversa fica fechada nos dois sentidos.`
          : `Você desbloqueou ${nome}.`,
    })
  } else if (resultado.tipo === "falha") {
    avisar({ texto: mensagemDaFalha(resultado.falha, acao), tipo: "erro" })
  }
}
