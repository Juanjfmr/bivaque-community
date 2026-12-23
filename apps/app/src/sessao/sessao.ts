import { progressoDoServidor } from "@/src/entrada/estado"
import type { Progresso } from "@/src/entrada/estrutura/fluxo"
import { FalhaDaEntrada, lerProgresso, lerVerificacao } from "@/src/entrada/servidor"

/** Nível de acesso da conta: 0 sem verificação, 1 CPF, 2 documento. */
export type Nivel = 0 | 1 | 2

export type Sessao =
  | Readonly<{ estado: "visitante" }>
  | Readonly<{
      estado: "entrada"
      passo: Progresso["etapa"]
      nivel: Nivel
      progresso: Progresso
    }>
  | Readonly<{ estado: "conta"; nivel: Nivel }>

/**
 * O único lugar que traduz as rotas reais em quem está usando o app.
 * Falha de leitura sobe como erro: quem não está autenticado é só o 401 do
 * servidor, nunca uma falha de rede ou indisponibilidade.
 */
export async function lerSessao(): Promise<Sessao> {
  const progresso = await lerProgresso()
  if (!progresso.autenticado) return { estado: "visitante" }

  let verificacao: Awaited<ReturnType<typeof lerVerificacao>>
  try {
    verificacao = await lerVerificacao()
  } catch (erro) {
    if (erro instanceof FalhaDaEntrada && erro.status === 401) return { estado: "visitante" }
    throw erro
  }

  const nivel = verificacao.nivel
  if (nivel !== 0 && nivel !== 1 && nivel !== 2) {
    throw new FalhaDaEntrada("verificacao-indisponivel", 200)
  }

  const atual = progressoDoServidor(progresso)
  if (atual.etapa !== "inicio") {
    return { estado: "entrada", passo: atual.etapa, nivel, progresso: atual }
  }
  return { estado: "conta", nivel }
}
