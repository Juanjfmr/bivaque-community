import { useRouter } from "@tanstack/react-router"
import { useEffect, useRef } from "react"

import { lerEntrada } from "@/lib/navegacao/entrada"
import type { CargaDaEntrada } from "@/lib/navegacao/restauracao"
import { rotaPeloCaminho } from "@/lib/navegacao/rotas"
import { useCasca } from "@/src/contexto/casca"

import {
  chaveDaRolagemDaRaiz,
  guardarRolagemDaRaiz,
  lerRolagemDaRaiz,
  posicaoAoEntrar,
  primeiraVisitaDaEntrada,
  type RaizComRolagemGuardada,
} from "./rolagem-da-raiz"

type Roteador = ReturnType<typeof useRouter>

/** Entradas do histórico já vistas nesta página: a revisita (Voltar) não é nova. */
const ENTRADAS_VISTAS = new Set<string>()

/**
 * A rolagem de uma lista de uma raiz (Início, Comunidade, Mercado) lembrada na
 * sessão (V1-001). `lista` identifica a lista dentro da raiz (aba, filtro, tópico):
 * trocar de lista troca a posição guardada.
 *
 * Usado na mesma tela, logo depois de `useRolagemEFoco`. A navegação espera a
 * carga e aplica a posição da entrada; este hook espera a mesma carga e, só numa
 * entrada nova, aplica a guardada da lista. Uma entrada revisitada fica com a
 * posição dela (inclusive o topo). Com uma sobreposição aberta, nada é restaurado.
 */
export function useRolagemDaRaiz(
  raiz: RaizComRolagemGuardada,
  carga: CargaDaEntrada,
  lista: string,
): void {
  const roteador = useRouter()
  const cidade = useCasca().cidade
  const chave = chaveDaRolagemDaRaiz(cidade, raiz, lista)
  // Só grava depois que a posição de entrada foi aplicada. Antes disso, a montagem
  // (conteúdo ainda curto, ou a navegação zerando a rolagem) emite rolagem com 0 e
  // sobrescreveria a posição guardada antes de ela ser lida.
  const armada = useRef(false)
  // A posição da sessão é aplicada uma vez por montagem: trocar de filtro depois
  // não reposiciona a rolagem.
  const restaurada = useRef(false)

  // Grava enquanto a própria raiz é a tela ativa e sem sobreposição aberta. O
  // encolhimento da saída para um detalhe pode disparar rolagem antes de este
  // efeito ser desmontado; sem a checagem, a posição do detalhe seria gravada.
  useEffect(() => {
    const alvo = conteudoDaRolagem()
    if (!alvo) return
    const aoRolar = () => {
      if (!armada.current || alturaRolavel(alvo) <= 0 || !raizAtiva(roteador, raiz)) return
      if (lerEntrada(roteador.state.location.state).sobreposicao !== null) return
      guardarRolagemDaRaiz(armazemDaSessao(), chave, alvo.scrollTop)
    }
    alvo.addEventListener("scroll", aoRolar, { passive: true })
    return () => alvo.removeEventListener("scroll", aoRolar)
  }, [roteador, raiz, chave])

  useEffect(() => {
    let desmontada = false
    armada.current = false
    void carga.concluida.then((concluiu) => {
      if (!concluiu || desmontada) return
      const atual = lerEntrada(roteador.state.location.state)
      if (!restaurada.current && atual.sobreposicao === null) {
        restaurada.current = true
        const alvo = conteudoDaRolagem()
        if (alvo) {
          const nova = primeiraVisitaDaEntrada(ENTRADAS_VISTAS, atual.chave)
          const guardada = nova ? lerRolagemDaRaiz(armazemDaSessao(), chave) : 0
          const posicao = posicaoAoEntrar(atual.rolagem, guardada)
          // Com posição na entrada, a navegação já a aplicou: não há o que fazer aqui.
          if (posicao !== atual.rolagem) alvo.scrollTop = posicao
        }
      }
      armada.current = true
    })
    return () => {
      desmontada = true
      armada.current = false
    }
  }, [carga, roteador, chave])
}

function conteudoDaRolagem(): HTMLElement | null {
  return document.getElementById("conteudo")
}

function alturaRolavel(alvo: HTMLElement): number {
  return Math.max(0, alvo.scrollHeight - alvo.clientHeight)
}

/** A raiz é a tela do endereço atual (a última correspondência do roteador). */
function raizAtiva(roteador: Roteador, raiz: RaizComRolagemGuardada): boolean {
  const ultima = roteador.state.matches.at(-1)
  if (ultima === undefined) return false
  return rotaPeloCaminho(ultima.routeId)?.nome === raiz
}

/** O sessionStorage da aba, ou nenhum quando o navegador o bloqueia. */
function armazemDaSessao(): Storage | undefined {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}
