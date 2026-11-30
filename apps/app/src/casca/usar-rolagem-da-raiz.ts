import { useRouter } from "@tanstack/react-router"
import { useEffect, useRef } from "react"

import { lerEntrada } from "@/lib/navegacao/entrada"
import type { CargaDaEntrada } from "@/lib/navegacao/restauracao"
import { rotaPeloCaminho } from "@/lib/navegacao/rotas"

import {
  guardarRolagemDaRaiz,
  lerRolagemDaRaiz,
  posicaoAoEntrar,
  type RaizComRolagemGuardada,
} from "./rolagem-da-raiz"

type Roteador = ReturnType<typeof useRouter>

/**
 * A rolagem de uma raiz (Início, Comunidade, Mercado) lembrada na sessão (V1-001).
 *
 * Usado na mesma tela, logo depois de `useRolagemEFoco`. A restauração da
 * navegação espera a carga e aplica a posição da entrada; este hook espera a
 * mesma carga e, se a entrada não traz posição, aplica a guardada da raiz. As
 * continuações de uma promessa rodam na ordem em que foram registradas, e a
 * navegação registra a dela primeiro: a posição da sessão vem depois da dela.
 */
export function useRolagemDaRaiz(raiz: RaizComRolagemGuardada, carga: CargaDaEntrada): void {
  const roteador = useRouter()
  // Só grava depois que a posição de entrada foi aplicada. Antes disso, a montagem
  // (conteúdo ainda curto, ou a navegação zerando a rolagem) emite rolagem com 0 e
  // sobrescreveria a posição guardada antes de ela ser lida.
  const armada = useRef(false)

  // Grava enquanto a própria raiz é a tela ativa. O encolhimento da saída para um
  // detalhe pode disparar rolagem antes de este efeito ser desmontado; sem a
  // checagem, a posição do detalhe seria gravada como se fosse da raiz.
  useEffect(() => {
    const alvo = conteudoDaRolagem()
    if (!alvo) return
    const aoRolar = () => {
      if (!armada.current || alturaRolavel(alvo) <= 0 || !raizAtiva(roteador, raiz)) return
      guardarRolagemDaRaiz(armazemDaSessao(), raiz, alvo.scrollTop)
    }
    alvo.addEventListener("scroll", aoRolar, { passive: true })
    return () => alvo.removeEventListener("scroll", aoRolar)
  }, [roteador, raiz])

  useEffect(() => {
    let desmontada = false
    armada.current = false
    void carga.concluida.then((concluiu) => {
      if (!concluiu || desmontada) return
      const alvo = conteudoDaRolagem()
      if (alvo) {
        const atual = lerEntrada(roteador.state.location.state)
        const guardada = lerRolagemDaRaiz(armazemDaSessao(), raiz)
        const posicao = posicaoAoEntrar(atual.rolagem, guardada)
        // Com posição na entrada, a navegação já a aplicou: não há o que fazer aqui.
        if (posicao !== atual.rolagem) alvo.scrollTop = posicao
      }
      armada.current = true
    })
    return () => {
      desmontada = true
      armada.current = false
    }
  }, [carga, roteador, raiz])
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
