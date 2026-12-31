import { PASSOS_DA_MUDANCA } from "@bivaque/contracts/mudanca"

/**
 * O que os lembretes dizem (F09 R14). O banco guarda só do que se trata; o nome
 * do negócio e o título do anúncio são lidos na hora, pela sessão da pessoa. Sem
 * leitura, a frase continua inteira e não nomeia nada.
 */

type Lembrete = Readonly<{ acao: string; alvoTipo: string; alvoId: string }>

export type AnuncioLembrado = Readonly<{ titulo: string; precoCents: number | null }>

export type AlvosDosLembretes = Readonly<{
  negocios: ReadonlyMap<string, string>
  anuncios: ReadonlyMap<string, AnuncioLembrado>
}>

const SEM_ALVOS: AlvosDosLembretes = { negocios: new Map(), anuncios: new Map() }
const ACAO_DO_PASSO = "moving_step_"

export function fraseDoLembrete(aviso: Lembrete, alvos: AlvosDosLembretes = SEM_ALVOS): string {
  if (aviso.alvoTipo === "provider") {
    return `Deu certo com ${alvos.negocios.get(aviso.alvoId) ?? "o negócio que você chamou"}?`
  }
  if (aviso.alvoTipo === "listing") {
    return alvos.anuncios.get(aviso.alvoId)?.precoCents === 0 ? "Já doou?" : "Já vendeu?"
  }
  const passo = PASSOS_DA_MUDANCA.find(({ id }) => aviso.acao === `${ACAO_DO_PASSO}${id}`)
  return passo?.titulo ?? "Veja o próximo passo da sua mudança"
}

export function detalheDoLembrete(aviso: Lembrete, alvos: AlvosDosLembretes = SEM_ALVOS): string {
  if (aviso.alvoTipo === "provider") return "Sua resposta ajuda a próxima família."
  if (aviso.alvoTipo === "listing") {
    const titulo = alvos.anuncios.get(aviso.alvoId)?.titulo
    return titulo === undefined
      ? "Seu anúncio continua na lista. Diga se ainda está disponível."
      : `“${titulo}” continua na lista. Diga se ainda está disponível.`
  }
  return "Minha Mudança. É o passo desta semana."
}

function emReais(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100)
}

/**
 * "Berço branco, R$ 150". Sem bairro: pode ser vila. Anúncio que a sessão não lê mais (vendido,
 * apagado) fica sem detalhe.
 */
export function detalheDoAchado(anuncio: AnuncioLembrado | undefined): string | null {
  if (anuncio === undefined) return null
  const { titulo, precoCents } = anuncio
  if (precoCents === null) return `${titulo}, a combinar`
  return `${titulo}, ${precoCents === 0 ? "doação" : emReais(precoCents)}`
}
