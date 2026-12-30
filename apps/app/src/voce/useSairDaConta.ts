import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { useAvisos } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { tentarSairDaConta } from "./envio"
import { mensagemDaFalha } from "./falha"
import { limparRascunhosDoPerfil } from "./rascunho-perfil"

/** Sair da conta com um toque: some do aparelho no sucesso e volta ao Início; na falha, nada muda. */
export function useSairDaConta(aoFalhar: (mensagem: string) => void) {
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const avisar = useAvisos()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopoDaConta(), "sair"))).current
  const montado = useRef(true)
  const [saindo, setSaindo] = useState(false)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const sair = async () => {
    if (saindo || guarda.ocupado()) return
    setSaindo(true)
    const resultado = await tentarSairDaConta({
      guarda,
      cliente,
      mensagem: (falha) => mensagemDaFalha(falha, "sair"),
    })
    if (resultado.tipo === "enviado") {
      limparRascunhosDoPerfil()
      avisar({ texto: "Você saiu da conta" })
      void navegar({ href: "/", replace: true })
      return
    }
    if (!montado.current) return
    setSaindo(false)
    if (resultado.tipo === "falha") aoFalhar(resultado.mensagem)
  }

  return { sair: () => void sair(), saindo }
}
