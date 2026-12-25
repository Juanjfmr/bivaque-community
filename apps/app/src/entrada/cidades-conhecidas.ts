/**
 * Capitais e cidades com guarnição: servem só para completar o que a pessoa
 * escreve. O código IBGE vem sempre do catálogo do servidor, e quem não acha a
 * cidade aqui escolhe pelo estado, com os 5.570 municípios.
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

const CIDADES: readonly CidadeConhecida[] = Object.entries(LISTA).flatMap(([uf, nomes]) =>
  nomes.split("|").map((nome) => ({ nome, uf })),
)

/** Sem acento, caixa e espaço sobrando: "belem" acha "Belém". */
export function simplificar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()
}

/** Até seis cidades com o texto no nome; as que começam por ele vêm antes. */
export function acharConhecidas(texto: string, limite = 6): readonly CidadeConhecida[] {
  const termo = simplificar(texto)
  if (termo.length < 2) return []
  const comeca = (cidade: CidadeConhecida) => simplificar(cidade.nome).startsWith(termo)
  return CIDADES.filter(({ nome }) => simplificar(nome).includes(termo))
    .sort((a, b) => Number(comeca(b)) - Number(comeca(a)) || a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, limite)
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
