import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { type AcaoOtimista, criarAcaoOtimista, type ResultadoDoToque } from "@/lib/acao-otimista"
import { mudarSalvo, type Negocio } from "@/lib/dados/negocios"
import { type NovoAviso, useAvisos } from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { mensagemDaFalha } from "./falha"
import {
  alternarSalvoOtimista,
  atualizarFicha,
  atualizarPaginas,
  avisoDoSalvo,
  chaveDoSalvo,
  type DadosDaLista,
} from "./salvo"

/** Uma trava só por conta e negócio, compartilhada pela lista e pela ficha. */
const acaoCompartilhada: AcaoOtimista = criarAcaoOtimista()

function atualizarCache(cliente: QueryClient, escopo: string, id: string, salvo: boolean): void {
  cliente.setQueriesData<DadosDaLista>(
    { queryKey: ["voce", escopo, "negocios-salvos"] },
    (anterior) => (anterior === undefined ? undefined : atualizarPaginas(anterior, id, salvo)),
  )
  cliente.setQueriesData<DadosDaLista>({ queryKey: ["negocios", escopo, "lista"] }, (anterior) =>
    anterior === undefined ? undefined : atualizarPaginas(anterior, id, salvo),
  )
  cliente.setQueryData<Negocio>(["negocios", escopo, "ficha", id], (anterior) =>
    anterior === undefined ? undefined : atualizarFicha(anterior, id, salvo),
  )
}

function cancelarLeituras(cliente: QueryClient, escopo: string, id: string): void {
  void cliente.cancelQueries({ queryKey: ["negocios", escopo, "lista"] })
  void cliente.cancelQueries({ queryKey: ["voce", escopo, "negocios-salvos"] })
  void cliente.cancelQueries({ queryKey: ["negocios", escopo, "ficha", id] })
}

function invalidarAoTerminar(cliente: QueryClient, escopo: string, id: string): void {
  void cliente.invalidateQueries({ queryKey: ["negocios", escopo, "lista"] })
  void cliente.invalidateQueries({ queryKey: ["voce", escopo, "negocios-salvos"] })
  void cliente.invalidateQueries({ queryKey: ["negocios", escopo, "ficha", id] })
}

/**
 * O núcleo de salvar/tirar dos salvos: aplica na hora, grava uma vez por conta e
 * negócio, cancela as leituras em voo antes de mudar o cache e invalida lista e
 * ficha ao terminar para reconciliar com o servidor.
 */
export async function alternarSalvo(opcoes: {
  cliente: QueryClient
  escopo: string
  id: string
  salvoAtual: boolean
  avisar: (aviso: NovoAviso) => void
  acao?: AcaoOtimista
}): Promise<ResultadoDoToque> {
  const { cliente, escopo, id, salvoAtual, avisar } = opcoes
  const resultado = await alternarSalvoOtimista({
    acao: opcoes.acao ?? acaoCompartilhada,
    id,
    chave: chaveDoSalvo(escopo, id),
    salvoAtual,
    aplicar: (alvo) => {
      cancelarLeituras(cliente, escopo, id)
      atualizarCache(cliente, escopo, id, alvo)
    },
    reverter: () => atualizarCache(cliente, escopo, id, salvoAtual),
    gravar: (alvo) => mudarSalvo(id, alvo),
    mensagemDaRecusa: (falha) => mensagemDaFalha(falha, "salvar"),
  })
  if (resultado.tipo !== "ignorado") invalidarAoTerminar(cliente, escopo, id)
  if (resultado.tipo === "sucesso") {
    avisar({
      texto: avisoDoSalvo(!salvoAtual),
      desfazer: () => {
        void alternarSalvo({ ...opcoes, salvoAtual: !salvoAtual })
      },
    })
  } else if (resultado.tipo === "recusa" && resultado.mensagem !== "") {
    avisar({ texto: resultado.mensagem, tipo: "erro" })
  }
  return resultado
}

/**
 * Salvar e tirar dos salvos com resposta na hora, volta atrás na recusa e
 * Desfazer no aviso. A lista e a ficha da mesma conta são atualizadas juntas.
 */
export function useAlternarSalvo(): (id: string, salvoAtual: boolean) => void {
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
