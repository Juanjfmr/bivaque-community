import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { rotuloDaCategoria } from "@/src/inicio/categorias"
import { VILA_DE_MANAUS } from "@/src/voce/vila-militar"
import { segmento } from "./busca"
import { comCategoria, type FiltrosDeNegocios, filtrarNegocios, grupoDe } from "./filtros"
import { ATENDIMENTOS, rotuloDoAtendimento } from "./opcoes"

export type Opcao = Readonly<{ valor: string; rotulo: string; conta: number; ligada: boolean }>

const porNome = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base" })

/** Liga ou desliga um valor, sem repetir. */
export function alternar(lista: readonly string[], valor: string): readonly string[] {
  return lista.includes(valor) ? lista.filter((item) => item !== valor) : [...lista, valor]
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
      rotulo: rotuloDoAtendimento(codigo),
      filtros: { ...filtros, atendimento: alternar(filtros.atendimento, codigo) },
    })),
    ...filtros.bairros.map((bairro) => ({
      rotulo: bairro,
      filtros: { ...filtros, bairros: alternar(filtros.bairros, bairro) },
    })),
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
