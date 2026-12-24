import { FalhaDaEntrada, lerProgresso, lerVerificacao } from "@/src/entrada/abertura"
import type { Progresso } from "@/src/entrada/estrutura/base"
import { fixarEscopoDaConta } from "./cache"

/** Nível de acesso da conta: 0 sem verificação, 1 CPF, 2 documento. */
export type Nivel = 0 | 1 | 2

export type Sessao =
  | Readonly<{ estado: "visitante" }>
  | Readonly<{
      estado: "entrada"
      escopo: string
      passo: Progresso["etapa"]
      nivel: Nivel
      progresso: Progresso
    }>
  | Readonly<{ estado: "conta"; escopo: string; nivel: Nivel }>

/**
 * O único lugar que traduz as rotas reais em quem está usando o app.
 * Falha de leitura sobe como erro: quem não está autenticado é só o 401 do
 * servidor, nunca uma falha de rede ou indisponibilidade.
 */
export async function lerSessao(): Promise<Sessao> {
  // As duas leituras não dependem uma da outra; sobem juntas para poupar uma
  // ida e volta antes do primeiro conteúdo. Sem sessão, a verificação não se
  // aplica: a recusa dela é ignorada (e tratada abaixo para não ficar solta).
  const progressoPedido = lerProgresso()
  const verificacaoPedida = lerVerificacao()
  verificacaoPedida.catch(() => undefined)
  const progresso = await progressoPedido
  if (!progresso.autenticado) {
    fixarEscopoDaConta(undefined)
    return { estado: "visitante" }
  }

  // O escopo da conta (e a limpeza do que era da conta anterior) acontece
  // antes de qualquer tela protegida ser desenhada com esta sessão.
  const escopo = fixarEscopoDaConta(progresso.conta, undefined, true)

  let verificacao: Awaited<ReturnType<typeof lerVerificacao>>
  try {
    verificacao = await verificacaoPedida
  } catch (erro) {
    if (erro instanceof FalhaDaEntrada && erro.status === 401) {
      fixarEscopoDaConta(undefined)
      return { estado: "visitante" }
    }
    throw erro
  }

  const nivel = verificacao.nivel
  if (nivel !== 0 && nivel !== 1 && nivel !== 2) {
    throw new FalhaDaEntrada("verificacao-indisponivel", 200)
  }

  // A leitura do progresso e da verificação é da sessão; a tradução para o
  // fluxo (e o resto da entrada) entra sob demanda.
  const { progressoDoServidor, verificacaoDoStatus } = await import("@/src/entrada/estado")
  const atual = progressoDoServidor(progresso)
  atual.verificacao = verificacaoDoStatus(verificacao.status)
  if (!verificacao.membroDaCidade && verificacao.status !== "verified") {
    if (verificacao.documento === undefined) atual.verificacao = "documento-indisponivel"
    if (verificacao.documento === "in_review") atual.verificacao = "documento-em-analise"
  }
  if (atual.etapa !== "inicio") {
    return { estado: "entrada", escopo, passo: atual.etapa, nivel, progresso: atual }
  }
  return { estado: "conta", escopo, nivel }
}
