import { useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { mensagemDaFalha } from "@/src/entrada/respostas"
import { FalhaDaEntrada } from "@/src/entrada/servidor"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"

export function useAcaoDaEntrada(conectado: boolean) {
  const cliente = useQueryClient()
  const emCurso = useRef(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState("")

  async function agir(
    executar: () => Promise<void>,
    mensagem: (falha: unknown) => string = (falha) =>
      mensagemDaFalha(falha, "Não foi possível continuar agora. Tente de novo."),
  ) {
    if (emCurso.current || !conectado) return
    emCurso.current = true
    setOcupado(true)
    setErro("")
    try {
      await executar()
    } catch (falha) {
      setErro(mensagem(falha))
      if (falha instanceof FalhaDaEntrada && falha.status === 401) {
        void cliente.invalidateQueries({ queryKey: CHAVE_DA_SESSAO })
      }
    } finally {
      emCurso.current = false
      setOcupado(false)
    }
  }

  return { agir, erro, setErro, ocupado, bloqueado: ocupado || !conectado }
}
