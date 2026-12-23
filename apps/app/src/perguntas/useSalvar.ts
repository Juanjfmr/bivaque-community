import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useState } from "react"
import { useAvisos } from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { alternarSalvaDaPergunta, salvaEmCurso } from "./salvar"

export type AlternarSalvaPergunta = Readonly<{
  alternar: (id: string, salvaAtual: boolean) => void
  salvando: (id: string) => boolean
}>

/**
 * Salvar e tirar dos salvos com resposta na hora, volta atrás na recusa e
 * Desfazer no aviso. A trava e o cache são compartilhados pela lista e pela
 * conversa; o indicador de carregamento é o da linha tocada.
 */
export function useAlternarSalvaPergunta(): AlternarSalvaPergunta {
  const cliente = useQueryClient()
  const escopo = escopoDaConta()
  const avisar = useAvisos()
  const [emCurso, setEmCurso] = useState<ReadonlySet<string>>(new Set())

  const salvando = useCallback((id: string) => emCurso.has(id), [emCurso])

  const alternar = useCallback(
    (id: string, salvaAtual: boolean) => {
      if (salvaEmCurso(escopo, id)) return
      setEmCurso((atual) => {
        if (atual.has(id)) return atual
        const novo = new Set(atual)
        novo.add(id)
        return novo
      })
      void alternarSalvaDaPergunta({ cliente, escopo, id, salvaAtual, avisar }).finally(() => {
        setEmCurso((atual) => {
          if (!atual.has(id)) return atual
          const novo = new Set(atual)
          novo.delete(id)
          return novo
        })
      })
    },
    [avisar, cliente, escopo],
  )

  return { alternar, salvando }
}
