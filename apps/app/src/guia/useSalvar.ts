import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { type AcaoOtimista, criarAcaoOtimista, type ResultadoDoToque } from "@/lib/acao-otimista"
import { marcarNoGuia, type VerbeteDoGuia } from "@/lib/dados/guia"
import { type NovoAviso, useAvisos } from "@/src/ds"
import { alternarSalvoOtimista } from "@/src/negocios/salvo"
import { escopoDaConta } from "@/src/sessao/cache"
import { chaveDosSalvos } from "./consulta"
import { mensagemDaFalha } from "./falha"
import {
  atualizarPaginas,
  atualizarVerbete,
  avisoDoSalvo,
  chaveDoSalvo,
  type DadosDaListaDoGuia,
} from "./salvo"

/** Uma trava só por conta e referência, compartilhada pela lista e pelo verbete. */
const acaoCompartilhada: AcaoOtimista = criarAcaoOtimista()

function atualizarCache(cliente: QueryClient, escopo: string, id: string, salvo: boolean): void {
  // Depois da troca de conta o cache já é outro; resposta antiga não grava nele.
  if (escopoDaConta() !== escopo) return
  cliente.setQueriesData<DadosDaListaDoGuia>({ queryKey: ["guia", escopo, "lista"] }, (anterior) =>
    anterior === undefined ? undefined : atualizarPaginas(anterior, id, salvo),
  )
  cliente.setQueryData<VerbeteDoGuia>(["guia", escopo, "verbete", id], (anterior) =>
    anterior === undefined ? undefined : atualizarVerbete(anterior, id, salvo),
  )
}

function cancelarLeituras(cliente: QueryClient, escopo: string, id: string): void {
  void cliente.cancelQueries({ queryKey: ["guia", escopo, "lista"] })
  void cliente.cancelQueries({ queryKey: ["guia", escopo, "verbete", id] })
}

function invalidarAoTerminar(cliente: QueryClient, escopo: string, id: string): void {
  if (escopoDaConta() !== escopo) return
  void cliente.invalidateQueries({ queryKey: ["guia", escopo, "lista"] })
  void cliente.invalidateQueries({ queryKey: ["guia", escopo, "verbete", id] })
  void cliente.invalidateQueries({ queryKey: chaveDosSalvos(escopo) })
}

/**
 * Salvar/remover referência do Guia: aplica na hora, grava uma vez por conta e
 * referência, volta atrás na recusa e reconcilia lista, verbete e Salvos ao fim.
 */
export async function alternarSalvo(opcoes: {
  cliente: QueryClient
  escopo: string
  id: string
  salvoAtual: boolean
  avisar: (aviso: NovoAviso) => void
}): Promise<ResultadoDoToque> {
  const { cliente, escopo, id, salvoAtual, avisar } = opcoes
  const resultado = await alternarSalvoOtimista({
    acao: acaoCompartilhada,
    id,
    chave: chaveDoSalvo(escopo, id),
    salvoAtual,
    aplicar: (alvo) => {
      cancelarLeituras(cliente, escopo, id)
      atualizarCache(cliente, escopo, id, alvo)
    },
    reverter: () => atualizarCache(cliente, escopo, id, salvoAtual),
    gravar: (alvo) => marcarNoGuia(id, alvo),
    mensagemDaRecusa: (falha) => mensagemDaFalha(falha, "salvar"),
  })
  if (escopoDaConta() !== escopo) return resultado
  if (resultado.tipo !== "ignorado") invalidarAoTerminar(cliente, escopo, id)
  if (resultado.tipo === "sucesso") {
    avisar({
      texto: avisoDoSalvo(!salvoAtual),
      desfazer: () => {
        void alternarSalvo({ cliente, escopo, id, salvoAtual: !salvoAtual, avisar })
      },
    })
  } else if (resultado.tipo === "recusa" && resultado.mensagem !== "") {
    avisar({ texto: resultado.mensagem, tipo: "erro" })
  }
  return resultado
}

export function useAlternarSalvoDoGuia(): (id: string, salvoAtual: boolean) => void {
  const cliente = useQueryClient()
  const escopo = escopoDaConta()
  const avisar = useAvisos()
  return useCallback(
    (id: string, salvoAtual: boolean) => {
      void alternarSalvo({ cliente, escopo, id, salvoAtual, avisar })
    },
    [avisar, cliente, escopo],
  )
}
