import { useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { useAvisos } from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { alternarSalvoDoAnuncio, salvoDoAnuncioEmCurso } from "./salvar"

/**
 * Salvar e tirar dos salvos com resposta na hora, volta atrás na recusa e
 * Desfazer no aviso. A trava é por conta e anúncio.
 */
export function useAlternarSalvoDoAnuncio(): (id: string, salvoAtual: boolean) => void {
  const cliente = useQueryClient()
  const escopo = escopoDaConta()
  const avisar = useAvisos()

  return useCallback(
    (id: string, salvoAtual: boolean) => {
      if (salvoDoAnuncioEmCurso(escopo, id)) return
      void alternarSalvoDoAnuncio({ cliente, escopo, id, salvoAtual, avisar })
    },
    [avisar, cliente, escopo],
  )
}
