import { PASSOS_DA_MUDANCA } from "@bivaque/contracts/mudanca"
import { bairroParaQuemLe } from "../providers/vila"

/**
 * O que os lembretes dizem (F09 R14). O banco guarda só do que se trata; o nome
 * do negócio e o título do anúncio são lidos na hora, pela sessão da pessoa. Sem
 * leitura, a frase continua inteira e não nomeia nada.
 */

type Lembrete = Readonly<{ acao: string; alvoTipo: string; alvoId: string }>

export type AnuncioLembrado = Readonly<{
  titulo: string
  precoCents: number | null
  bairro: string | null
  prazoTerminou: boolean
}>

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
    /* vale como o anúncio está agora: o prazo pode ter terminado, ou sido renovado, depois do aviso */
    const anuncio = alvos.anuncios.get(aviso.alvoId)
    if (anuncio?.prazoTerminou ?? aviso.acao === "listing_expired") {
      return anuncio === undefined
        ? "O prazo do seu anúncio terminou e ele saiu da lista."
        : `O prazo de “${anuncio.titulo}” terminou e ele saiu da lista.`
    }
    return anuncio === undefined
      ? "Seu anúncio continua na lista. Diga se ainda está disponível."
      : `“${anuncio.titulo}” continua na lista. Diga se ainda está disponível.`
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
 * "Berço branco, R$ 150, Centro". O bairro sai quando é vila e quem lê não mora nela. Anúncio que
 * a sessão não lê mais (vendido, apagado) fica sem detalhe.
 */
export function detalheDoAchado(
  anuncio: AnuncioLembrado | undefined,
  meuBairro: string | null = null,
): string | null {
  if (anuncio === undefined) return null
  const { titulo, precoCents } = anuncio
  const preco =
    precoCents === null ? "a combinar" : precoCents === 0 ? "doação" : emReais(precoCents)
  const bairro = bairroParaQuemLe(anuncio.bairro, meuBairro)
  return [titulo, preco, ...(bairro === null ? [] : [bairro])].join(", ")
}
