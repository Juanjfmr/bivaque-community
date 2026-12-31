import { infiniteQueryOptions, type QueryClient, useInfiniteQuery } from "@tanstack/react-query"
import {
  type Indicacao,
  lerIndicacoes,
  type MinhaIndicacao,
  type PaginaDeIndicacoes,
} from "@/lib/dados/indicacoes"
import { escopoDaConta } from "@/src/sessao/cache"
import { chaveDaFicha } from "./consulta"

/** Tudo o que a seção precisa saber, já juntando as páginas de notas sem repetir id. */
export type DadosDasIndicacoes = Readonly<{
  total: number
  situacao: PaginaDeIndicacoes["situacao"]
  podeIndicar: boolean
  podeEditar: boolean
  podeEscreverNota: boolean
  chamou?: boolean
  minhaIndicacao: MinhaIndicacao | null
  indicacoes: readonly Indicacao[]
  proximo: string | null
}>

export function chaveDasIndicacoes(escopo: string, negocioId: string) {
  return ["negocios", escopo, "indicacoes", negocioId] as const
}

export function juntarIndicacoes(
  paginas: readonly PaginaDeIndicacoes[],
): DadosDasIndicacoes | null {
  const primeira = paginas[0]
  if (primeira === undefined) return null
  const vistos = new Set<string>()
  const indicacoes: Indicacao[] = []
  for (const pagina of paginas) {
    for (const indicacao of pagina.indicacoes) {
      if (vistos.has(indicacao.id)) continue
      vistos.add(indicacao.id)
      indicacoes.push(indicacao)
    }
  }
  const ultima = paginas[paginas.length - 1] ?? primeira
  return {
    total: primeira.total,
    situacao: primeira.situacao,
    podeIndicar: primeira.podeIndicar,
    podeEditar: primeira.podeEditar,
    podeEscreverNota: primeira.podeEscreverNota,
    chamou: primeira.chamou === true,
    minhaIndicacao: primeira.minhaIndicacao,
    indicacoes,
    proximo: ultima.proximo,
  }
}

export function opcoesDasIndicacoes(escopo: string, negocioId: string) {
  return infiniteQueryOptions({
    queryKey: chaveDasIndicacoes(escopo, negocioId),
    queryFn: ({ signal, pageParam }) =>
      lerIndicacoes(negocioId, {
        signal,
        ...(pageParam !== null ? { depois: pageParam } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximo ?? undefined,
    retry: false,
    staleTime: 30_000,
  })
}

export function useIndicacoes(negocioId: string) {
  const escopo = escopoDaConta()
  return useInfiniteQuery(opcoesDasIndicacoes(escopo, negocioId))
}

/** Depois de escrever, a seção, a ficha e a contagem na lista são relidas. */
export function invalidarDepoisDeEscrever(
  cliente: QueryClient,
  escopo: string,
  negocioId: string,
): void {
  void cliente.invalidateQueries({ queryKey: chaveDasIndicacoes(escopo, negocioId) })
  void cliente.invalidateQueries({ queryKey: chaveDaFicha(escopo, negocioId) })
  void cliente.invalidateQueries({ queryKey: ["negocios", escopo, "lista"] })
  void cliente.invalidateQueries({ queryKey: ["voce", escopo, "minhas-indicacoes"] })
}

/** A nota escrita, sem espaços nas pontas; vazia é voto sem nota. */
export function notaDaIndicacao(nota: string | null): string | null {
  if (nota === null) return null
  const limpa = nota.trim()
  return limpa === "" ? null : limpa
}

/**
 * Bairro civil só aparece como "Família de <bairro>". Vila ou bairro militar
 * nunca vai para a tela, mesmo que venha na resposta.
 */
export function bairroDaIndicacao(bairro: string | null): string | null {
  if (bairro === null) return null
  const limpo = bairro.trim()
  if (limpo === "") return null
  const normalizado = limpo.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  if (/militar|exercito|marinha|aeronautica|forca aerea/.test(normalizado)) return null
  return limpo
}

/** Dia da indicação (`YYYY-MM-DD`) por extenso curto, sem hora e sem pular de fuso. */
export function diaDaIndicacao(dia: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia)
  if (partes === null) return ""
  const ano = Number(partes[1])
  const mes = Number(partes[2])
  const numero = Number(partes[3])
  const data = new Date(ano, mes - 1, numero, 12)
  if (
    Number.isNaN(data.getTime()) ||
    data.getFullYear() !== ano ||
    data.getMonth() !== mes - 1 ||
    data.getDate() !== numero
  )
    return ""
  return data.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

/** Zero famílias nunca vira "0": o convite curto toma o lugar da contagem. */
export function totalDeFamilias(total: number): string | null {
  if (total <= 0) return null
  return total === 1 ? "1 família indica" : `${total.toLocaleString("pt-BR")} famílias indicam`
}

/** Estado inicial da folha: nova nasce sem nota e com o bairro desligado; edição parte do que existe. */
export function formularioInicialDaIndicacao(minha: MinhaIndicacao | null): {
  nota: string
  mostrarBairro: boolean
} {
  return { nota: minha?.nota ?? "", mostrarBairro: minha?.mostrarBairro === true }
}

/** Frase neutra quando a conta/família pode indicar, mas não pode escrever nota. */
export const TEXTO_DA_INDICACAO_SEM_NOTA = "Sua indicação vale como voto, sem texto."

/** A indicação sumiu enquanto a folha estava aberta; nunca vira um POST novo. */
export const TEXTO_DA_INDICACAO_SUMIU =
  "Esta indicação não está mais ativa. Feche e indique de novo, se quiser."

export type EntradaDaListaDeIndicacoes = Readonly<{
  indicacao: Indicacao
  nota: string | null
  bairro: string | null
  dia: string
}>

/**
 * Só entra na lista o que tem texto ou bairro autorizado. Sem os dois, a
 * indicação continua no total, mas não vira linha (nem está "só vazia").
 */
export function entradasDaListaDeIndicacoes(
  indicacoes: readonly Indicacao[],
): readonly EntradaDaListaDeIndicacoes[] {
  const visiveis: EntradaDaListaDeIndicacoes[] = []
  for (const indicacao of indicacoes) {
    const nota = notaDaIndicacao(indicacao.nota)
    const bairro = bairroDaIndicacao(indicacao.bairro)
    if (nota === null && bairro === null) continue
    visiveis.push({ indicacao, nota, bairro, dia: diaDaIndicacao(indicacao.dia) })
  }
  return visiveis
}

export type AcaoDoEnvioDaIndicacao = "indicar" | "editar" | "sumiu"

/**
 * O modo (editar ou indicar) é fixado ao abrir a folha: se estava editando e a
 * indicação sumiu na releitura, a folha dá erro em vez de publicar uma nova.
 */
export function acaoDoEnvioDaIndicacao(
  editando: boolean,
  minha: MinhaIndicacao | null,
): AcaoDoEnvioDaIndicacao {
  if (!editando) return "indicar"
  return minha === null ? "sumiu" : "editar"
}

/** O que esta conta pode fazer com a própria indicação; `null` quando nada. */
export function acaoDeIndicar(dados: DadosDasIndicacoes | null): "indicar" | "editar" | null {
  if (dados === null) return null
  if (dados.situacao === "nenhuma" && dados.podeIndicar) return "indicar"
  if (dados.situacao === "minha" && dados.podeEditar && dados.minhaIndicacao !== null)
    return "editar"
  return null
}
