import type { EstadoDoPasso } from "@bivaque/contracts/mudanca"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import { type EstadoDaMudanca, lerMudanca, salvarMes, salvarPasso } from "@/lib/dados/mudanca"
import { useAvisos } from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { gravarNaContaSeMesmoEscopo } from "@/src/voce/consulta"
import { TEXTOS_DA_MUDANCA } from "./conteudo"
import { executarEnvioDaConta } from "./fila"
import { aplicarPasso, restaurarPasso } from "./regras"

function mensagemDeFalha(erro: unknown, tipo: "mes" | "passo"): string {
  if (erro instanceof FalhaDaApi) {
    if (erro.codigo === "rede") {
      return tipo === "mes" ? TEXTOS_DA_MUDANCA.semConexaoMes : TEXTOS_DA_MUDANCA.semConexaoPasso
    }
    if (erro.codigo === "limite") return TEXTOS_DA_MUDANCA.limite
    if (erro.codigo === "recusado") {
      return erro.mensagem !== null && erro.mensagem.trim() !== ""
        ? erro.mensagem
        : TEXTOS_DA_MUDANCA.contaVetada
    }
  }
  return tipo === "mes" ? TEXTOS_DA_MUDANCA.falhaMes : TEXTOS_DA_MUDANCA.falhaPasso
}

/**
 * O plano da sessão no servidor, com escrita otimista e volta em caso de falha.
 *
 * As escritas são enfileiradas uma por vez: dois toques rápidos em passos
 * diferentes viram duas operações atômicas no banco, na ordem em que a pessoa
 * tocou, e nenhuma sobrescreve a outra. A tela mostra a mudança na hora; só no
 * fim da fila o estado relido do servidor substitui o otimista. Se uma
 * operação falha, só o passo dela volta ao que era e a pessoa recebe a
 * mensagem própria (sem conexão, limite, conta vetada ou falha comum).
 */
export function usePlanoDaMudanca() {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const chave = ["mudanca", escopo] as const
  const consulta = useQuery({
    queryKey: chave,
    queryFn: ({ signal }) => lerMudanca({ signal }),
    retry: false,
    staleTime: 30_000,
  })
  const [local, setLocal] = useState<EstadoDaMudanca | null>(null)
  const estadoRef = useRef<EstadoDaMudanca | null>(null)
  const pendentes = useRef(0)
  const fila = useRef<Promise<void>>(Promise.resolve())
  const ultimoDoServidor = useRef<EstadoDaMudanca | null>(null)
  const montado = useRef(true)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  useEffect(() => {
    if (consulta.data === undefined) return
    if (pendentes.current > 0) return
    if (escopoDaConta() !== escopo) return
    estadoRef.current = consulta.data
    setLocal(consulta.data)
  }, [consulta.data, escopo])

  const definir = (novo: EstadoDaMudanca) => {
    estadoRef.current = novo
    if (montado.current) setLocal(novo)
  }

  const enfileirar = (
    requisicao: () => Promise<EstadoDaMudanca>,
    aoFalhar: (erro: unknown) => void,
    aoConcluir?: (() => void) | undefined,
  ) => {
    pendentes.current += 1
    fila.current = fila.current.then(async () => {
      try {
        await executarEnvioDaConta({
          escopoDoEnvio: escopo,
          requisicao,
          aoResponder: (resposta) => {
            ultimoDoServidor.current = resposta
          },
          aoFalhar,
          estaNaTela: () => montado.current,
          ...(aoConcluir === undefined ? {} : { aoConcluir }),
        })
      } finally {
        pendentes.current -= 1
        if (pendentes.current === 0) {
          const servidor = ultimoDoServidor.current
          ultimoDoServidor.current = null
          if (servidor !== null) {
            if (gravarNaContaSeMesmoEscopo(cliente, escopo, chave, servidor)) {
              estadoRef.current = servidor
              if (montado.current) setLocal(servidor)
            }
          } else if (montado.current && escopoDaConta() === escopo) {
            void consulta.refetch()
          }
        }
      }
    })
  }

  const mudarPasso = (
    passo: string,
    estado: EstadoDoPasso,
    aoConcluir?: (() => void) | undefined,
  ) => {
    const atual = estadoRef.current
    if (atual === null) return
    const antes = {
      feito: atual.feitos.includes(passo),
      dispensado: atual.dispensados.includes(passo),
    }
    const otimista = aplicarPasso(atual, passo, estado)
    if (otimista === atual) return
    definir(otimista)
    enfileirar(
      () => salvarPasso(passo, estado),
      (erro) => {
        const base = estadoRef.current
        if (base !== null) definir(restaurarPasso(base, passo, antes))
        avisar({ texto: mensagemDeFalha(erro, "passo"), tipo: "erro" })
      },
      aoConcluir,
    )
  }

  const mudarMes = (mes: string | null, aoConcluir?: (() => void) | undefined) => {
    const atual = estadoRef.current
    if (atual === null) return
    const antes = atual.mes
    definir({ ...atual, mes })
    enfileirar(
      () => salvarMes(mes),
      (erro) => {
        const base = estadoRef.current
        if (base !== null && base.mes === mes) definir({ ...base, mes: antes })
        avisar({ texto: mensagemDeFalha(erro, "mes"), tipo: "erro" })
      },
      aoConcluir,
    )
  }

  return {
    estado: local ?? consulta.data ?? null,
    carregando: consulta.isPending && local === null,
    erroDaLeitura: consulta.isError && local === null ? consulta.error : null,
    tentarDeNovo: () => void consulta.refetch(),
    mudarPasso,
    mudarMes,
  }
}
