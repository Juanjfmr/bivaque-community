import {
  infiniteQueryOptions,
  type QueryClient,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { lerEstadoDasPreferencias } from "@/lib/dados/avisos"
import { type IndicacaoDaConta, lerMinhasIndicacoes } from "@/lib/dados/indicacoes"
import { type InicioDaCidade, lerInicio } from "@/lib/dados/inicio"
import {
  type AnuncioDaLista,
  type ListaDeSalvos,
  type ListaDoMercado,
  lerMeusAnuncios,
  listarAnunciosSalvos,
} from "@/lib/dados/mercado"
import { type ListaDeNegocios, lerNegocios, type ResumoDoNegocio } from "@/lib/dados/negocios"
import {
  type ListaDePerguntas,
  lerPerguntas,
  lerPerguntasSalvas,
  type PerguntaDaLista,
  type PerguntaSalva,
} from "@/lib/dados/perguntas"
import {
  listarMinhasSugestoes,
  type PaginaDeSugestoes,
  type SugestaoDeNegocio,
} from "@/lib/dados/sugestoes-negocio"
import {
  type BairroDoPerfil,
  lerAfilicao,
  lerAvatar,
  lerBairro,
  lerBloqueados,
  lerFamilia,
  lerPerfil,
} from "@/lib/dados/voce"
import { lerVerificacao } from "@/src/entrada/servidor"
import { inicioConfirmado } from "@/src/inicio/consulta"
import { escopoDaConta } from "@/src/sessao/cache"

/**
 * Consultas da área "Você" (F10): a conta no centro, sob demande e com chave
 * por conta. Nenhuma consulta compartilha chave com outra jornada — a chave
 * leva o escopo para a conta A nunca ler o que a conta B deixou no cache.
 */

export function chaveDoPerfil(escopo: string) {
  return ["voce", escopo, "perfil"] as const
}
export function chaveDaVerificacao(escopo: string) {
  return ["voce", escopo, "verificacao"] as const
}
export function chaveDoAvatar(escopo: string) {
  return ["voce", escopo, "avatar"] as const
}
export function chaveDoBairro(escopo: string) {
  return ["voce", escopo, "bairro"] as const
}
/** O bairro para editar, com o código da cidade; o de cima vem do Início. */
export function chaveDoBairroDoPerfil(escopo: string) {
  return ["voce", escopo, "bairro-do-perfil"] as const
}
export function chaveDasMinhasIndicacoes(escopo: string) {
  return ["voce", escopo, "minhas-indicacoes"] as const
}
export function chaveDasPreferencias(escopo: string) {
  return ["voce", escopo, "preferencias"] as const
}
export function chaveDaFamilia(escopo: string) {
  return ["voce", escopo, "familia"] as const
}
export function chaveDosBloqueados(escopo: string) {
  return ["voce", escopo, "bloqueados"] as const
}
export function chaveDaAfiliacao(escopo: string) {
  return ["voce", escopo, "afiliacao"] as const
}
export function chaveDasMinhasPerguntas(escopo: string) {
  return ["voce", escopo, "minhas-perguntas"] as const
}
export function chaveDosMeusDesapegos(escopo: string) {
  return ["voce", escopo, "meus-desapegos"] as const
}
export function chaveDasMinhasSugestoes(escopo: string) {
  return ["voce", escopo, "minhas-sugestoes"] as const
}
export function chaveDasPerguntasSalvas(escopo: string) {
  return ["voce", escopo, "perguntas-salvas"] as const
}
export function chaveDosDesapegosSalvos(escopo: string) {
  return ["voce", escopo, "desapegos-salvos"] as const
}
export function chaveDosNegociosSalvos(escopo: string) {
  return ["voce", escopo, "negocios-salvos"] as const
}

/**
 * Grava no cache da conta que enviou, mesmo depois de a tela fechar; se o
 * escopo mudou (outra conta), não grava.
 */
export function gravarNaContaSeMesmoEscopo<T>(
  cliente: Pick<QueryClient, "setQueryData">,
  escopoDoEnvio: string,
  chave: readonly unknown[],
  dado: T,
): boolean {
  if (escopoDaConta() !== escopoDoEnvio) return false
  cliente.setQueryData(chave, dado)
  return true
}

export type BairroDaConta = Readonly<{
  cidade: string
  bairro: string | null
  /** A leitura do Início já trouxe o bairro; sem ele não há o que mostrar. */
  lido: boolean
}>

function resumirBairro(inicio: InicioDaCidade): BairroDaConta {
  return {
    cidade: inicio.cidade,
    bairro: inicio.bairro !== null && inicio.bairro.trim() !== "" ? inicio.bairro : null,
    lido: true,
  }
}

export function usePerfilDaConta() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDoPerfil(escopo),
    queryFn: ({ signal }) => lerPerfil({ signal }),
    retry: false,
    staleTime: 30_000,
  })
}

export function useVerificacaoDaConta() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDaVerificacao(escopo),
    queryFn: () => lerVerificacao(),
    retry: false,
    staleTime: 30_000,
  })
}

export function useAvatarDaConta() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDoAvatar(escopo),
    queryFn: ({ signal }) => lerAvatar({ signal }),
    retry: false,
    staleTime: 30_000,
  })
}

/**
 * O bairro da conta: usa o Início já lido no cache (outra tela) quando existe;
 * senão lê o Início. Evita a segunda chamada ao entrar em Desapegos pelo Início.
 */
export async function lerBairroDaConta(
  cliente: QueryClient,
  escopo: string,
  signal?: AbortSignal,
): Promise<BairroDaConta> {
  return resumirBairro(
    inicioConfirmado(cliente, escopo) ?? (await lerInicio(signal === undefined ? {} : { signal })),
  )
}

/**
 * O bairro novo no cache da conta. O Início e a lista de desapegos leem por
 * bairro: o que estava guardado com o antigo sai, para a próxima abertura reler.
 */
export function aplicarBairroGravado(
  cliente: QueryClient,
  escopo: string,
  bairro: string | null,
): void {
  cliente.setQueryData<BairroDoPerfil>(chaveDoBairroDoPerfil(escopo), (anterior) =>
    anterior === undefined ? anterior : { ...anterior, bairro },
  )
  cliente.setQueryData<BairroDaConta>(chaveDoBairro(escopo), (anterior) =>
    anterior === undefined ? anterior : { ...anterior, bairro },
  )
  cliente.removeQueries({ queryKey: ["inicio", escopo] })
  /* o filtro, os selos e a ordem da vila seguem o bairro: nada fica guardado de quando ele era outro */
  cliente.removeQueries({ queryKey: ["negocios", escopo] })
  cliente.removeQueries({ queryKey: ["perguntas", escopo] })
  cliente.removeQueries({ queryKey: ["busca", escopo] })
  cliente.removeQueries({ queryKey: ["mudanca", "negocios", escopo] })
  /* o sino fica: ele não diz bairro e está sempre na tela */
  cliente.removeQueries({ queryKey: ["avisos", escopo, "lista"] })
  cliente.removeQueries({ queryKey: ["avisos", escopo, "agora"] })
}

export function useBairroDaConta() {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  return useQuery({
    queryKey: chaveDoBairro(escopo),
    queryFn: ({ signal }) => lerBairroDaConta(cliente, escopo, signal),
    retry: false,
    staleTime: 60_000,
  })
}

export function useBairroDoPerfil() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDoBairroDoPerfil(escopo),
    queryFn: ({ signal }) => lerBairro({ signal }),
    retry: false,
    staleTime: 60_000,
  })
}

export function usePreferenciasDeAviso() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDasPreferencias(escopo),
    queryFn: ({ signal }) => lerEstadoDasPreferencias({ signal }),
    retry: false,
    staleTime: 30_000,
  })
}

export function useFamiliaDaConta() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDaFamilia(escopo),
    queryFn: ({ signal }) => lerFamilia({ signal }),
    retry: false,
    staleTime: 30_000,
  })
}

export function useBloqueadosDaConta() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDosBloqueados(escopo),
    queryFn: ({ signal }) => lerBloqueados({ signal }),
    retry: false,
    staleTime: 30_000,
  })
}

export function useAfilicaoDaConta() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDaAfiliacao(escopo),
    queryFn: ({ signal }) => lerAfilicao({ signal }),
    retry: false,
    staleTime: 30_000,
  })
}

function juntarPorId<T extends { id: string }>(paginas: readonly (readonly T[])[]): T[] {
  const vistos = new Set<string>()
  const itens: T[] = []
  for (const pagina of paginas) {
    for (const item of pagina) {
      if (vistos.has(item.id)) continue
      vistos.add(item.id)
      itens.push(item)
    }
  }
  return itens
}

export function perguntasDasMinhas(paginas: readonly ListaDePerguntas[]): PerguntaDaLista[] {
  return juntarPorId(paginas.map((pagina) => pagina.perguntas))
}

export function desapegosDosMeus(paginas: readonly ListaDoMercado[]): AnuncioDaLista[] {
  return juntarPorId(paginas.map((pagina) => pagina.anuncios)).filter(
    (anuncio) => anuncio.tipo === "item",
  )
}

export function sugestoesDasMinhas(paginas: readonly PaginaDeSugestoes[]): SugestaoDeNegocio[] {
  return juntarPorId(paginas.map((pagina) => pagina.sugestoes))
}

export function desapegosSalvosDaConta(paginas: readonly ListaDeSalvos[]): AnuncioDaLista[] {
  // Quem acabou de tirar vê sair na hora; o cache guarda o item com `salvo: false`.
  return juntarPorId(paginas.map((pagina) => pagina.anuncios)).filter((anuncio) => anuncio.salvo)
}

export function negociosSalvosDaConta(paginas: readonly ListaDeNegocios[]): ResumoDoNegocio[] {
  return juntarPorId(paginas.map((pagina) => pagina.negocios)).filter(
    (negocio) => negocio.salvo === true,
  )
}

export function useMinhasIndicacoes() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDasMinhasIndicacoes(escopo),
    queryFn: ({ signal }): Promise<readonly IndicacaoDaConta[]> => lerMinhasIndicacoes({ signal }),
    retry: false,
    staleTime: 30_000,
  })
}

export function useMinhasPerguntas() {
  const escopo = escopoDaConta()
  return useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: chaveDasMinhasPerguntas(escopo),
      queryFn: ({ signal, pageParam }) =>
        lerPerguntas({
          signal,
          filtro: "minhas",
          ...(pageParam === null ? {} : { depois: pageParam }),
        }),
      initialPageParam: null as string | null,
      getNextPageParam: (ultima) => ultima.proximo ?? undefined,
      retry: false,
      staleTime: 30_000,
    }),
  )
}

export function useMeusDesapegos() {
  const escopo = escopoDaConta()
  return useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: chaveDosMeusDesapegos(escopo),
      queryFn: ({ signal, pageParam }) =>
        lerMeusAnuncios({
          signal,
          ...(pageParam === null ? {} : { depois: pageParam }),
        }),
      initialPageParam: null as string | null,
      getNextPageParam: (ultima) => ultima.proximo ?? undefined,
      retry: false,
      staleTime: 30_000,
    }),
  )
}

export function useMinhasSugestoesDeNegocio() {
  const escopo = escopoDaConta()
  return useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: chaveDasMinhasSugestoes(escopo),
      queryFn: ({ signal, pageParam }) =>
        listarMinhasSugestoes({
          signal,
          ...(pageParam === null ? {} : { depois: pageParam }),
        }),
      initialPageParam: null as string | null,
      getNextPageParam: (ultima) => ultima.proximo ?? undefined,
      retry: false,
      staleTime: 30_000,
    }),
  )
}

export function usePerguntasSalvasDaConta() {
  const escopo = escopoDaConta()
  return useQuery({
    queryKey: chaveDasPerguntasSalvas(escopo),
    queryFn: ({ signal }): Promise<readonly PerguntaSalva[]> => lerPerguntasSalvas({ signal }),
    retry: false,
    staleTime: 30_000,
  })
}

export function useDesapegosSalvosDaConta() {
  const escopo = escopoDaConta()
  return useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: chaveDosDesapegosSalvos(escopo),
      queryFn: ({ signal, pageParam }) =>
        listarAnunciosSalvos(
          {
            tipo: "item",
            ...(pageParam === null ? {} : { depois: pageParam }),
          },
          { signal },
        ),
      initialPageParam: null as string | null,
      getNextPageParam: (ultima) => ultima.proximo ?? undefined,
      retry: false,
      staleTime: 30_000,
    }),
  )
}

export function useNegociosSalvosDaConta() {
  const escopo = escopoDaConta()
  return useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: chaveDosNegociosSalvos(escopo),
      queryFn: ({ signal, pageParam }) =>
        lerNegocios({
          signal,
          salvos: true,
          ...(pageParam === null ? {} : { depois: pageParam }),
        }),
      initialPageParam: null as string | null,
      getNextPageParam: (ultima) => ultima.proximo ?? undefined,
      retry: false,
      staleTime: 30_000,
    }),
  )
}
