import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { rotuloDaCategoria } from "@/src/inicio/categorias"
import { textoComLink } from "@/src/navegacao/compartilhar"
import { escopoDaConta } from "@/src/sessao/cache"
import { problemaDaResposta } from "./formulario"

/** O negócio escolhido para a resposta que a pessoa está escrevendo. */
export type NegocioEscolhido = Readonly<{ id: string; nome: string }>

/** Quem só escolhe o negócio também responde: o texto é opcional. */
export const TEXTO_SO_COM_NEGOCIO = "Indico este negócio."

export function textoDaResposta(texto: string, negocio: NegocioEscolhido | null): string {
  const limpo = texto.trim()
  return limpo === "" && negocio !== null ? TEXTO_SO_COM_NEGOCIO : limpo
}

export function podeEnviarResposta(texto: string, negocio: NegocioEscolhido | null): boolean {
  return problemaDaResposta(textoDaResposta(texto, negocio)) === null
}

export function chaveDoNegocioEscolhido(escopo: string, perguntaId: string) {
  return ["rascunho-resposta", escopo, perguntaId, "negocio"] as const
}

export function guardarNegocioEscolhido(
  cliente: QueryClient,
  escopo: string,
  perguntaId: string,
  negocio: NegocioEscolhido | null,
): void {
  cliente.setQueryData(chaveDoNegocioEscolhido(escopo, perguntaId), negocio)
}

/** Como o texto do rascunho: em memória, por conta e pergunta, e some ao sair da conta. */
export function useNegocioEscolhido(perguntaId: string) {
  const cliente = useQueryClient()
  const escopo = escopoDaConta()
  const { data } = useQuery<NegocioEscolhido | null>({
    queryKey: chaveDoNegocioEscolhido(escopo, perguntaId),
    queryFn: () => null,
    enabled: false,
    initialData: null,
    gcTime: Infinity,
    staleTime: Infinity,
  })
  const escolher = (negocio: NegocioEscolhido | null) =>
    guardarNegocioEscolhido(cliente, escopo, perguntaId, negocio)
  return [data, escolher] as const
}

/**
 * A mensagem para o grupo da família leva só o negócio e o link de volta: nunca
 * o telefone, a pergunta ou o nome de quem indicou.
 */
export function linkParaMandarNegocio(
  negocio: Readonly<{ id: string; nome: string; categoria: string }>,
): string | null {
  const caminho = caminhoComParametros("negocio", { id: negocio.id })
  if (caminho === null) return null
  const titulo = `${negocio.nome}, ${rotuloDaCategoria(negocio.categoria)}\nVeja no Bivaque`
  return `https://wa.me/?text=${encodeURIComponent(textoComLink(titulo, caminho))}`
}
