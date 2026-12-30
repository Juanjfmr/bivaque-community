import { acharNomes } from "./busca-de-nomes"
import { type CidadeConhecida, CONHECIDAS } from "./cidades-conhecidas"

/**
 * Os 5.571 municípios do IBGE, só com nome e UF. A lista entra quando a pessoa
 * começa a escrever; o código da cidade escolhida continua vindo do servidor.
 */
export async function carregarCidadesDoBrasil(): Promise<readonly CidadeConhecida[]> {
  const { default: porUf } = await import("./dados/cidades.json")
  return Object.entries(porUf).flatMap(([uf, nomes]) =>
    nomes.split("|").map((nome) => ({ nome, uf })),
  )
}

const CONHECIDA = new Set(CONHECIDAS.map(({ nome, uf }) => `${nome}/${uf}`))
const UF_NO_FIM = /^(.{2,}?)[\s,/-]+([a-z]{2})$/i

/** Até seis cidades. "santa maria rs" já escolhe o estado; as mais conhecidas vêm antes. */
export function acharCidades(
  texto: string,
  cidades: readonly CidadeConhecida[],
  limite = 6,
): readonly CidadeConhecida[] {
  const [, nome = "", fim = ""] = UF_NO_FIM.exec(texto.trim()) ?? []
  const uf = fim.toUpperCase()
  const daUf = nome === "" ? [] : cidades.filter((cidade) => cidade.uf === uf)
  const peso = (cidade: CidadeConhecida) => (CONHECIDA.has(`${cidade.nome}/${cidade.uf}`) ? 1 : 0)
  const comUf = acharNomes(nome, daUf, (cidade) => cidade.nome, limite, peso)
  return comUf.length > 0
    ? comUf
    : acharNomes(texto, cidades, (cidade) => cidade.nome, limite, peso)
}
