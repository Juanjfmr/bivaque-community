import { horarioJaServe } from "@bivaque/domain"
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { rotuloDaCategoria } from "@/src/inicio/categorias"
import { VILA_DE_MANAUS } from "@/src/voce/vila-militar"
import { segmento } from "./busca"
import { comCategoria, type FiltrosDeNegocios, filtrarNegocios, grupoDe } from "./filtros"
import { ATENDIMENTOS, ehQuando, QUANDO, rotuloDoAtendimento } from "./opcoes"

export type Opcao = Readonly<{ valor: string; rotulo: string; conta: number; ligada: boolean }>

const porNome = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base" })

/** Liga ou desliga um valor, sem repetir. */
export function alternar(lista: readonly string[], valor: string): readonly string[] {
  return lista.includes(valor) ? lista.filter((item) => item !== valor) : [...lista, valor]
}

/** O Quando é uma escolha só: marcar "Amanhã" tira "Aberto agora". */
export function alternarAtendimento(lista: readonly string[], codigo: string): readonly string[] {
  return alternar(
    ehQuando(codigo) ? lista.filter((item) => item === codigo || !ehQuando(item)) : lista,
    codigo,
  )
}

function contagem(negocios: readonly ResumoDoNegocio[], valores: (n: ResumoDoNegocio) => string[]) {
  const total = new Map<string, number>()
  for (const negocio of negocios) {
    for (const valor of valores(negocio)) total.set(valor, (total.get(valor) ?? 0) + 1)
  }
  return total
}

function opcoesDe(total: ReadonlyMap<string, number>, ligadas: readonly string[]): Opcao[] {
  return [...new Set([...total.keys(), ...ligadas])].sort(porNome).map((valor) => ({
    valor,
    rotulo: valor,
    conta: total.get(valor) ?? 0,
    ligada: ligadas.includes(valor),
  }))
}

/** Tipos de serviço da categoria: o segmento da ficha, quando diz mais do que a categoria. */
export function opcoesDeTipo(negocios: readonly ResumoDoNegocio[], filtros: FiltrosDeNegocios) {
  if (filtros.categoria === null) return []
  const base = filtrarNegocios(negocios, { ...filtros, tipos: [] })
  const total = contagem(base, (n) => (segmento(n) === n.categoriaNome ? [] : [segmento(n)]))
  return opcoesDe(total, filtros.tipos)
}

/** Cada bairro conta quem atende nele, já com os outros filtros. */
export function opcoesDeBairro(negocios: readonly ResumoDoNegocio[], filtros: FiltrosDeNegocios) {
  const base = filtrarNegocios(negocios, { ...filtros, bairros: [] })
  return opcoesDe(
    contagem(base, (n) => [...new Set(n.bairros ?? [])]),
    filtros.bairros,
  )
}

/** Só aparece o que separa a lista: nem o que ninguém tem, nem o que todos têm. */
export function opcoesDeAtendimento(
  negocios: readonly ResumoDoNegocio[],
  filtros: FiltrosDeNegocios,
): Opcao[] {
  const total = filtrarNegocios(negocios, filtros).length
  return ATENDIMENTOS.flatMap(({ id, rotulo }) => {
    const ligada = filtros.atendimento.includes(id)
    const conta = filtrarNegocios(negocios, {
      ...filtros,
      atendimento: ligada ? filtros.atendimento : [...filtros.atendimento, id],
    }).length
    return ligada || (conta > 0 && conta < total) ? [{ valor: id, rotulo, conta, ligada }] : []
  })
}

/**
 * Quando atende. Some o que ninguém tem, o que todos têm e o "Ainda hoje" ou "Hoje à noite"
 * que traria os mesmos de "Aberto agora". Enquanto poucos informaram os dias, some tudo,
 * menos a escolha já feita.
 */
export function opcoesDeQuando(
  negocios: readonly ResumoDoNegocio[],
  filtros: FiltrosDeNegocios,
): Opcao[] {
  const base = filtrarNegocios(negocios, {
    ...filtros,
    atendimento: filtros.atendimento.filter((codigo) => !ehQuando(codigo)),
  })
  const quem = (codigo: string) =>
    base.filter((negocio) => negocio.agora?.quando.includes(codigo) === true).map(({ id }) => id)
  const agora = quem("aberto").join()
  const informaram = base.filter((negocio) => negocio.agora !== undefined).length
  const serve = horarioJaServe(informaram, base.length)
  return QUANDO.flatMap((valor) => {
    const ids = quem(valor)
    const ligada = filtros.atendimento.includes(valor)
    const repete = (valor === "hoje" || valor === "noite") && ids.join() === agora
    return ligada || (serve && ids.length > 0 && ids.length < base.length && !repete)
      ? [
          {
            valor,
            rotulo: rotuloDoAtendimento(valor, filtros.categoria),
            conta: ids.length,
            ligada,
          },
        ]
      : []
  })
}

/** O chip da barra: a escolha feita ou a primeira que ajuda; "Hoje à noite" fica nos filtros. */
export function quandoDaBarra(opcoes: readonly Opcao[]): Opcao | undefined {
  return opcoes.find((opcao) => opcao.ligada) ?? opcoes.find((opcao) => opcao.valor !== "noite")
}

export type FiltroQueSai = Readonly<{ rotulo: string; conta: number; filtros: FiltrosDeNegocios }>

/** Quando nada sobra: os filtros que, tirados, mais devolvem negócios. */
export function oQueTirar(
  negocios: readonly ResumoDoNegocio[],
  filtros: FiltrosDeNegocios,
): readonly FiltroQueSai[] {
  const saidas: Omit<FiltroQueSai, "conta">[] = [
    ...filtros.tipos.map((tipo) => ({
      rotulo: tipo,
      filtros: { ...filtros, tipos: alternar(filtros.tipos, tipo) },
    })),
    ...filtros.atendimento.map((codigo) => ({
      rotulo: rotuloDoAtendimento(codigo, filtros.categoria),
      filtros: { ...filtros, atendimento: alternar(filtros.atendimento, codigo) },
    })),
    ...filtros.bairros.map((bairro) => ({
      rotulo: bairro,
      filtros: { ...filtros, bairros: alternar(filtros.bairros, bairro) },
    })),
    ...(filtros.km === null
      ? []
      : [{ rotulo: `Até ${filtros.km} km`, filtros: { ...filtros, km: null } }]),
    ...(filtros.vila ? [{ rotulo: VILA_DE_MANAUS, filtros: { ...filtros, vila: false } }] : []),
    ...(filtros.salvo ? [{ rotulo: "Salvos", filtros: { ...filtros, salvo: false } }] : []),
    ...(filtros.categoria === null
      ? []
      : [{ rotulo: rotuloDaCategoria(filtros.categoria), filtros: comCategoria(filtros, null) }]),
    ...(filtros.grupo === null
      ? []
      : [
          {
            rotulo: grupoDe(filtros.grupo)?.rotulo ?? filtros.grupo,
            filtros: { ...filtros, grupo: null },
          },
        ]),
    ...(filtros.q.trim() === ""
      ? []
      : [{ rotulo: `“${filtros.q.trim()}”`, filtros: { ...filtros, q: "" } }]),
  ]
  return saidas
    .map((saida) => ({ ...saida, conta: filtrarNegocios(negocios, saida.filtros).length }))
    .filter((saida) => saida.conta > 0)
    .sort((a, b) => b.conta - a.conta)
}
