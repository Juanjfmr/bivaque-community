/**
 * Capitais e cidades com guarnição: vêm antes na busca e valem sozinhas enquanto
 * a lista do Brasil não chega. O código IBGE vem sempre do catálogo do servidor.
 */
const LISTA: Readonly<Record<string, string>> = {
  AC: "Rio Branco|Cruzeiro do Sul",
  AL: "Maceió",
  AM: "Manaus|Tabatinga|Tefé|São Gabriel da Cachoeira",
  AP: "Macapá",
  BA: "Salvador|Feira de Santana|Barreiras",
  CE: "Fortaleza",
  DF: "Brasília",
  ES: "Vitória|Vila Velha",
  GO: "Goiânia|Anápolis|Formosa",
  MA: "São Luís|Imperatriz",
  MG: "Belo Horizonte|Juiz de Fora|Lagoa Santa|Três Corações|Uberlândia",
  MS: "Campo Grande|Corumbá|Dourados|Ponta Porã",
  MT: "Cuiabá|Cáceres|Rondonópolis",
  PA: "Belém|Marabá|Santarém",
  PB: "João Pessoa",
  PE: "Recife|Petrolina",
  PI: "Teresina",
  PR: "Curitiba|Cascavel|Foz do Iguaçu|Ponta Grossa",
  RJ: "Rio de Janeiro|Niterói|Petrópolis|Resende|São Pedro da Aldeia",
  RN: "Natal|Parnamirim",
  RO: "Porto Velho",
  RR: "Boa Vista",
  RS: "Porto Alegre|Bagé|Canoas|Pelotas|Rio Grande|Santa Maria|Uruguaiana",
  SC: "Florianópolis|Blumenau|Joinville",
  SE: "Aracaju",
  SP: "São Paulo|Campinas|Guaratinguetá|Pirassununga|Santos|São José dos Campos",
  TO: "Palmas",
}

export type CidadeConhecida = Readonly<{ nome: string; uf: string }>

export const CONHECIDAS: readonly CidadeConhecida[] = Object.entries(LISTA).flatMap(([uf, nomes]) =>
  nomes.split("|").map((nome) => ({ nome, uf })),
)

/** Sem acento, caixa e espaço sobrando: "belem" acha "Belém". */
export function simplificar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()
}

const ESTADOS: Readonly<Record<string, string>> = {
  AC: "Acre",
  AL: "Alagoas",
  AM: "Amazonas",
  AP: "Amapá",
  BA: "Bahia",
  CE: "Ceará",
  DF: "Distrito Federal",
  ES: "Espírito Santo",
  GO: "Goiás",
  MA: "Maranhão",
  MG: "Minas Gerais",
  MS: "Mato Grosso do Sul",
  MT: "Mato Grosso",
  PA: "Pará",
  PB: "Paraíba",
  PE: "Pernambuco",
  PI: "Piauí",
  PR: "Paraná",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RO: "Rondônia",
  RR: "Roraima",
  RS: "Rio Grande do Sul",
  SC: "Santa Catarina",
  SE: "Sergipe",
  SP: "São Paulo",
  TO: "Tocantins",
}

export function nomeDoEstado(uf: string): string {
  return ESTADOS[uf] ?? uf
}

const UF_DO_IBGE: Readonly<Record<string, string>> = Object.fromEntries(
  "11RO 12AC 13AM 14RR 15PA 16AP 17TO 21MA 22PI 23CE 24RN 25PB 26PE 27AL 28SE 29BA 31MG 32ES 33RJ 35SP 41PR 42SC 43RS 50MS 51MT 52GO 53DF"
    .split(" ")
    .map((par) => [par.slice(0, 2), par.slice(2)]),
)

/** Os dois primeiros números do código do IBGE dizem o estado da cidade. */
export function ufDoCodigo(ibgeCode: string): string {
  return UF_DO_IBGE[ibgeCode.slice(0, 2)] ?? ""
}
