import { useQueryClient } from "@tanstack/react-query"
import { registrarChamada } from "@/lib/dados/indicacoes"
import { escopoDaConta } from "@/src/sessao/cache"
import { chaveDasIndicacoes } from "./indicacoes"

/**
 * Guarda que a pessoa chamou o negócio, para o Bivaque perguntar depois se deu certo. A conversa
 * abre na hora: esta gravação não espera, e se falhar a pessoa só não é perguntada.
 */
export function useRegistrarChamada(): (negocioId: string) => void {
  const cliente = useQueryClient()
  return (negocioId) => {
    const queryKey = chaveDasIndicacoes(escopoDaConta(), negocioId)
    registrarChamada(negocioId).then(
      () => cliente.invalidateQueries({ queryKey }),
      () => {},
    )
  }
}
