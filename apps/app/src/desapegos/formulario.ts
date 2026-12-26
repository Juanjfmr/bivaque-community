import { ehCategoriaDeDesapego, ehCondicaoDeDesapego } from "./catalogo"
import { dataDaqui, dataDeCalendarioValida, hojeEmDataLocal } from "./datas"

/** Réguas do formulário de desapego, iguais às do servidor (`lib/listings`). */

export const LIMITES_DESAPEGO = {
  tituloMin: 3,
  tituloMax: 120,
  descricaoMax: 2000,
  bairroMax: 80,
  retiradaMax: 120,
  precoMaxCents: 100_000_000,
} as const

export type ModoDoFormulario = "vender" | "doar"

export type CamposDoDesapego = Readonly<{
  titulo: string
  categoria: string
  condicao: string
  modo: ModoDoFormulario
  preco: string
  descricao: string
  bairro: string
  retirada: string
  disponivelAte: string
  /** Vazio é "a combinar"; doação ignora. */
  pagamento: string
}>

export const CAMPOS_DO_DESAPEGO_VAZIOS: CamposDoDesapego = {
  titulo: "",
  categoria: "",
  condicao: "",
  modo: "vender",
  preco: "",
  descricao: "",
  bairro: "",
  retirada: "",
  disponivelAte: "",
  pagamento: "",
}

export type CampoDoFormulario =
  | "titulo"
  | "categoria"
  | "condicao"
  | "preco"
  | "descricao"
  | "bairro"
  | "retirada"
  | "disponivelAte"

export type ErrosDoFormulario = Readonly<Partial<Record<CampoDoFormulario, string>>>

/** Whitespace colapsado como o servidor grava em `pickup_note`. */
export function normalizarRetirada(texto: string): string {
  return texto.trim().replace(/\s+/g, " ")
}

/** Centavos de um preço digitado ("650", "650,50" ou "650.50"); torto é null. */
export function centavosDoPreco(texto: string): number | null {
  const partes = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(texto.trim())
  if (partes === null) return null
  const reais = Number.parseInt(partes[1] ?? "", 10)
  const centavos = Number.parseInt((partes[2] ?? "").padEnd(2, "0") || "0", 10)
  const total = reais * 100 + centavos
  return Number.isSafeInteger(total) ? total : null
}

/** O preço no formato que a rota aceita (`0` é doação). */
export function precoParaEnvio(campos: Pick<CamposDoDesapego, "modo" | "preco">): string {
  if (campos.modo === "doar") return "0"
  const centavos = centavosDoPreco(campos.preco)
  if (centavos === null) return campos.preco.trim()
  if (centavos % 100 === 0) return String(centavos / 100)
  return `${Math.floor(centavos / 100)},${String(centavos % 100).padStart(2, "0")}`
}

/** O valor inicial do campo de preço a partir do anúncio gravado. */
export function precoDoAnuncio(precoCents: number | null): string {
  if (precoCents === null || precoCents === 0) return ""
  if (precoCents % 100 === 0) return String(precoCents / 100)
  return `${Math.floor(precoCents / 100)},${String(precoCents % 100).padStart(2, "0")}`
}

const PARECE_ENDERECO =
  /\b(rua|avenida|av\.?|travessa|alameda|rodovia|estrada|quadra|lote|bloco|apto|apartamento|complemento|cep)\b/i
const NUMERO_DE_CASA = /\b\d{1,5}\b/
const DATA_NO_NOME =
  /\b\d{1,2}º?\s+de\s+(janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?![\p{L}])/giu

/** O bairro é opcional; quando informado, não pode parecer endereço com número. */
export function bairroValido(valor: string): boolean {
  const texto = valor.trim()
  if (texto === "") return true
  if (PARECE_ENDERECO.test(texto)) return false
  return !NUMERO_DE_CASA.test(texto.replace(DATA_NO_NOME, " "))
}

export function validarFormulario(
  campos: CamposDoDesapego,
  opcoes: { novo: boolean; hoje?: string },
): ErrosDoFormulario {
  const erros: {
    titulo?: string
    categoria?: string
    condicao?: string
    preco?: string
    descricao?: string
    bairro?: string
    retirada?: string
    disponivelAte?: string
  } = {}

  const titulo = campos.titulo.trim()
  if (titulo.length < LIMITES_DESAPEGO.tituloMin) {
    erros.titulo = `O título precisa de pelo menos ${LIMITES_DESAPEGO.tituloMin} caracteres.`
  } else if (titulo.length > LIMITES_DESAPEGO.tituloMax) {
    erros.titulo = "O título passa de 120 caracteres."
  }
  if (!ehCategoriaDeDesapego(campos.categoria)) erros.categoria = "Escolha uma categoria."
  if (!ehCondicaoDeDesapego(campos.condicao)) erros.condicao = "Escolha a condição do item."

  if (campos.modo === "vender") {
    const preco = campos.preco.trim()
    if (preco === "") erros.preco = "Informe o preço ou escolha doar."
    else {
      const centavos = centavosDoPreco(preco)
      if (centavos === null) erros.preco = "Informe um valor como 650 ou 650,00."
      else if (centavos > LIMITES_DESAPEGO.precoMaxCents) {
        erros.preco = "O valor informado é alto demais."
      }
    }
  }

  const descricao = campos.descricao.trim()
  if (descricao.length > LIMITES_DESAPEGO.descricaoMax) {
    erros.descricao = "A descrição passa de 2000 caracteres."
  }

  const bairro = campos.bairro.trim()
  if (bairro.length > LIMITES_DESAPEGO.bairroMax) erros.bairro = "O bairro passa de 80 caracteres."
  else if (!bairroValido(bairro)) {
    erros.bairro = "Use só o bairro aqui. Não informe rua nem número."
  }

  if (normalizarRetirada(campos.retirada).length > LIMITES_DESAPEGO.retiradaMax) {
    erros.retirada = "A retirada pode ter até 120 caracteres."
  }

  const disponivelAte = campos.disponivelAte.trim()
  if (disponivelAte !== "") {
    if (!dataDeCalendarioValida(disponivelAte)) {
      erros.disponivelAte = "Informe uma data válida para a disponibilidade."
    } else if (opcoes.novo && disponivelAte < (opcoes.hoje ?? hojeEmDataLocal())) {
      erros.disponivelAte = "Escolha hoje ou uma data futura para a disponibilidade."
    }
  }

  return erros
}

const ORDEM_DOS_CAMPOS: readonly CampoDoFormulario[] = [
  "titulo",
  "categoria",
  "condicao",
  "preco",
  "descricao",
  "bairro",
  "retirada",
  "disponivelAte",
]

/** O primeiro problema na ordem em que os campos aparecem; vazio é formulário válido. */
export function primeiroProblema(erros: ErrosDoFormulario): string {
  for (const campo of ORDEM_DOS_CAMPOS) {
    const mensagem = erros[campo]
    if (mensagem !== undefined) return mensagem
  }
  return ""
}

export type AnuncioParaCampos = Readonly<{
  titulo: string
  categoria: string | null
  condicao: string | null
  precoCents: number | null
  descricao: string | null
  bairro: string | null
  retirada: string | null
  /** O último dia na lista, inclusive para quem nunca informou data. */
  naListaAte: string | null
  pagamento: string | null
}>

/** Anúncio que já saiu da lista abre a edição com um prazo novo: salvar o devolve. */
export function camposDoAnuncio(
  anuncio: AnuncioParaCampos,
  hoje: string = hojeEmDataLocal(),
): CamposDoDesapego {
  const ate = anuncio.naListaAte ?? ""
  return {
    titulo: anuncio.titulo,
    categoria: anuncio.categoria ?? "",
    condicao: anuncio.condicao ?? "",
    modo: anuncio.precoCents === 0 ? "doar" : "vender",
    preco: precoDoAnuncio(anuncio.precoCents),
    descricao: anuncio.descricao ?? "",
    bairro: anuncio.bairro ?? "",
    retirada: anuncio.retirada ?? "",
    disponivelAte: ate !== "" && ate < hoje ? dataDaqui(hoje, 30) : ate,
    pagamento: anuncio.pagamento ?? "",
  }
}

export function camposIguais(a: CamposDoDesapego, b: CamposDoDesapego): boolean {
  return (
    a.titulo === b.titulo &&
    a.categoria === b.categoria &&
    a.condicao === b.condicao &&
    a.modo === b.modo &&
    a.preco === b.preco &&
    a.descricao === b.descricao &&
    a.bairro === b.bairro &&
    a.retirada === b.retirada &&
    a.disponivelAte === b.disponivelAte &&
    a.pagamento === b.pagamento
  )
}

export function camposVazios(campos: CamposDoDesapego): boolean {
  return camposIguais(campos, CAMPOS_DO_DESAPEGO_VAZIOS)
}

/** Enquanto a foto está sendo preparada, o rodapé explica por que não dá para enviar. */
export function bloqueioDaFoto(fotoOcupada: boolean, edicao: boolean): string {
  if (!fotoOcupada) return ""
  return edicao
    ? "Preparando as fotos… aguarde para salvar."
    : "Preparando as fotos… aguarde para publicar."
}
