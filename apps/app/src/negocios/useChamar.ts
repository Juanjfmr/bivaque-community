import { Capacitor } from "@capacitor/core"
import { useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { type NovoAviso, useAvisos } from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { useRegistrarChamada } from "./chamada"
import { opcoesDaFicha } from "./consulta"
import { linkDoWhatsApp } from "./contato"
import { mensagemDaFalha } from "./falha"
import { escreverMensagem } from "./mensagem"

/**
 * Abre a conversa fora do app. A página do negócio é lida antes, então o navegador pode
 * segurar a janela nova: nesse caso a conversa abre no lugar desta.
 */
function abrirConversa(link: string): void {
  if (Capacitor.isNativePlatform()) {
    window.open(link, "_blank", "noopener,noreferrer")
    return
  }
  const janela = window.open(link, "_blank")
  if (janela === null) window.location.assign(link)
  else janela.opener = null
}

const SEM_CONTATO: NovoAviso = {
  texto: "Este negócio não tem mais WhatsApp na página.",
  tipo: "erro",
}

/** Chamar direto da lista: o número só é lido no toque, pela página do negócio. */
export function useChamar() {
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const registrar = useRegistrarChamada()
  const emCurso = useRef(false)
  const [chamando, setChamando] = useState<string | null>(null)
  const chamar = async (id: string) => {
    if (emCurso.current) return
    emCurso.current = true
    setChamando(id)
    try {
      const ficha = await cliente.fetchQuery(opcoesDaFicha(escopoDaConta(), id))
      const link = linkDoWhatsApp(ficha.telefone, escreverMensagem([], []))
      if (link === null) avisar(SEM_CONTATO)
      else {
        registrar(id)
        abrirConversa(link)
      }
    } catch (falha) {
      avisar({ texto: mensagemDaFalha(falha, "ficha"), tipo: "erro" })
    } finally {
      emCurso.current = false
      setChamando(null)
    }
  }
  return { chamar, chamando }
}
