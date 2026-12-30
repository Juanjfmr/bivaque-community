import type { QueryClient } from "@tanstack/react-query"
import { type AcaoOtimista, criarAcaoOtimista, type ResultadoDoToque } from "@/lib/acao-otimista"
import { marcarRespostaUtil, type PerguntaDaConversa } from "@/lib/dados/perguntas"
import type { NovoAviso } from "@/src/ds"
import { chaveDaPergunta } from "./consulta"
import { mensagemDaFalha } from "./estado"

/** A conversa com a marca de quem lê ligada ou desligada; repetir não soma de novo. */
export function comUtil(
  conversa: PerguntaDaConversa,
  respostaId: string,
  marcar: boolean,
): PerguntaDaConversa {
  return {
    ...conversa,
    respostas: conversa.respostas.map((resposta) =>
      resposta.id !== respostaId || resposta.util.minha === marcar
        ? resposta
        : {
            ...resposta,
            util: {
              ...resposta.util,
              minha: marcar,
              total: Math.max(0, resposta.util.total + (marcar ? 1 : -1)),
            },
          },
    ),
  }
}

/** Uma trava só por conta e resposta: sair e voltar da tela não grava duas vezes. */
const acao: AcaoOtimista = criarAcaoOtimista()

/** Marca ou tira o "Útil" na hora, volta atrás na recusa e oferece Desfazer. */
export async function marcarUtil(opcoes: {
  cliente: QueryClient
  escopo: string
  perguntaId: string
  respostaId: string
  marcar: boolean
  avisar: (aviso: NovoAviso) => void
  gravar?: typeof marcarRespostaUtil
}): Promise<ResultadoDoToque> {
  const { cliente, escopo, perguntaId, respostaId, marcar, avisar } = opcoes
  const queryKey = chaveDaPergunta(escopo, perguntaId)
  const pintar = (ligada: boolean) =>
    cliente.setQueryData<PerguntaDaConversa>(
      queryKey,
      (atual) => atual && comUtil(atual, respostaId, ligada),
    )
  // Uma leitura em voo devolveria o número antigo por cima do novo.
  await cliente.cancelQueries({ queryKey, exact: true })
  const resultado = await acao.executar(`${escopo}:${respostaId}`, {
    aplicar: () => pintar(marcar),
    reverter: () => pintar(!marcar),
    gravar: () => (opcoes.gravar ?? marcarRespostaUtil)(perguntaId, respostaId, marcar),
    mensagemDaRecusa: (falha) => mensagemDaFalha(falha, "util"),
  })
  if (resultado.tipo === "ignorado") return resultado
  void cliente.invalidateQueries({ queryKey, exact: true })
  if (resultado.tipo === "sucesso") {
    avisar({
      texto: marcar ? "Você marcou como útil" : "Voto retirado",
      desfazer: () => void marcarUtil({ ...opcoes, marcar: !marcar }),
    })
  } else {
    avisar({ texto: resultado.mensagem, tipo: "erro" })
  }
  return resultado
}
