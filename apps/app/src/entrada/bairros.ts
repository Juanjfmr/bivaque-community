import { VILA_DE_MANAUS } from "@/src/voce/vila-militar"
import { acharNomes } from "./busca-de-nomes"

const MANAUS = "1302603"
const PERTO_DA_VILA = ["São Lázaro", "Betânia", "Parque 10", "Japiim"]
/** O mesmo limite do perfil no banco. */
const TAMANHO_MAXIMO = 80
/** Cinco números ou mais é CEP ou documento, nunca bairro: a mesma regra do banco. */
const NUMERO_LONGO = /\d(?:[\d.\s-]*\d){4}/

const POR_UF = import.meta.glob<Readonly<Record<string, string>>>("./dados/bairros/*.json", {
  import: "default",
})

/** A vila militar da cidade, que a pessoa pode escolher como bairro. */
export function vilaDaCidade(cidadeIbge: string): string | null {
  return cidadeIbge === MANAUS ? VILA_DE_MANAUS : null
}

/** Os bairros da cidade no Censo 2022; vazio quando o IBGE não publica os dela. */
export async function carregarBairros(uf: string, cidadeIbge: string): Promise<readonly string[]> {
  const porCidade = await POR_UF[`./dados/bairros/${uf}.json`]?.()
  const nomes = porCidade?.[cidadeIbge]
  return nomes === undefined ? [] : nomes.split("|")
}

/** Os que aparecem antes de a pessoa escrever. */
export function primeirosBairros(
  cidadeIbge: string,
  bairros: readonly string[],
): readonly string[] {
  if (cidadeIbge === MANAUS) return PERTO_DA_VILA.filter((nome) => bairros.includes(nome))
  return [...bairros].sort((a, b) => Number(b === "Centro") - Number(a === "Centro")).slice(0, 4)
}

/** Cada um chama a vila de um jeito, e "Parque Dez" é o Parque 10. */
export function acharBairros(
  texto: string,
  bairros: readonly string[],
  vila: string | null,
): readonly string[] {
  if (vila !== null && /^(vila|vilinha|pnr)?\s*(militar|dos militares)|^pnr/i.test(texto.trim()))
    return [vila]
  const termo = texto.replace(/\bdez\b/i, "10")
  return acharNomes(termo, vila === null ? bairros : [vila, ...bairros], (nome) => nome)
}

/** O bairro limpo, ou vazio quando o texto não pode ser um. */
export function bairroEscrito(texto: string): string {
  const bairro = texto.trim().replace(/\s+/g, " ")
  return bairro.length < 2 || bairro.length > TAMANHO_MAXIMO || NUMERO_LONGO.test(bairro)
    ? ""
    : bairro
}
