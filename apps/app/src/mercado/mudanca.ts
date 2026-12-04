import { cepEmDigitos, errosDoDesapego } from "@/src/criar/formularios"

/**
 * A coleção Mudança do Mercado (V1-005): lógica pura de mês e de formulário, provada por teste.
 *
 * O mês é `MM/AAAA` e nada além; nenhuma função aqui produz, aceita ou mostra um dia. A janela é a
 * do banco (mês corrente do fuso de Brasília até 24 meses à frente): o banco recusa o que estiver
 * fora (22023) e a tela só oferece o que cabe.
 */

export const MES_DA_MUDANCA = /^(0[1-9]|1[0-2])\/[0-9]{4}$/

const NOMES_DOS_MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const

export type MesDaMudanca = Readonly<{ valor: string; rotulo: string }>

/** O mês corrente no fuso de Brasília, o mesmo que o banco usa para validar a escrita. */
function mesCorrente(agora: Date): { ano: number; mes: number } {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(agora)
  return {
    ano: Number(partes.find((parte) => parte.type === "year")?.value),
    mes: Number(partes.find((parte) => parte.type === "month")?.value),
  }
}

/** "03/2027" vira "março de 2027"; o que não é `MM/AAAA` volta vazio, nunca um mês inventado. */
export function rotuloDoMes(valor: string): string {
  if (!MES_DA_MUDANCA.test(valor)) return ""
  const [mes = "", ano = ""] = valor.split("/")
  return `${NOMES_DOS_MESES[Number(mes) - 1]} de ${ano}`
}

/**
 * O mês `MM/AAAA` já passou? Compara com o mês corrente de Brasília. O anúncio de Mudança cujo mês
 * passou continua existindo (a coleção o esconde), mas a tela não mostra mais o mês dele como se
 * fosse futuro. Valor que não é `MM/AAAA` conta como passado: nunca vira um mês exibido.
 */
export function mesDaMudancaPassou(valor: string, agora: Date = new Date()): boolean {
  if (!MES_DA_MUDANCA.test(valor)) return true
  const { ano, mes } = mesCorrente(agora)
  const [mm = "", aaaa = ""] = valor.split("/")
  return Number(aaaa) * 12 + Number(mm) < ano * 12 + mes
}

/** Os 25 meses que a Mudança aceita: do corrente a 24 meses à frente. */
export function mesesDaMudanca(agora: Date = new Date()): readonly MesDaMudanca[] {
  const { ano, mes } = mesCorrente(agora)
  const meses: MesDaMudanca[] = []
  for (let passo = 0; passo <= 24; passo += 1) {
    const indice = ano * 12 + (mes - 1) + passo
    const valor = `${String((indice % 12) + 1).padStart(2, "0")}/${Math.floor(indice / 12)}`
    meses.push({ valor, rotulo: rotuloDoMes(valor) })
  }
  return meses
}

export const LIMITES_DO_ENDERECO = { minimo: 3, maximo: 200 } as const

export type CampoDaMudanca =
  | "titulo"
  | "bairro"
  | "preco"
  | "descricao"
  | "cep"
  | "mes"
  | "endereco"
export type ErrosDaMudanca = Readonly<Partial<Record<CampoDaMudanca, string>>>

export type DadosDaMudanca = Readonly<{
  titulo: string
  descricao: string
  preco: string
  mes: string
  cep: string
  bairro: string
  localizacao: "exata" | "aproximada"
  endereco: string
}>

/**
 * As regras do desapego (título, preço, descrição) mais as da Mudança: mês dentro da janela, CEP
 * obrigatório (sem ele não há "exato" nem região) e, na escolha exata, um endereço de 3 a 200
 * caracteres. Na aproximada o endereço digitado não é exigido nem enviado.
 */
export function errosDaMudanca(dados: DadosDaMudanca, agora: Date = new Date()): ErrosDaMudanca {
  const erros: { -readonly [K in CampoDaMudanca]?: string } = { ...errosDoDesapego(dados) }
  if (!mesesDaMudanca(agora).some((mes) => mes.valor === dados.mes)) {
    erros.mes = "Escolha o mês da mudança, deste mês até os próximos 24 meses."
  }
  if (dados.cep.trim() === "") erros.cep = "Informe o CEP de onde sai a mudança."
  else if (cepEmDigitos(dados.cep) === null) erros.cep = "Informe um CEP com oito dígitos."
  if (dados.localizacao === "exata") {
    const endereco = dados.endereco.trim()
    if (
      endereco.length < LIMITES_DO_ENDERECO.minimo ||
      endereco.length > LIMITES_DO_ENDERECO.maximo
    ) {
      erros.endereco = "Para mostrar o endereço exato, informe o endereço."
    }
  }
  return erros
}
