import type { NomeIcone } from "@/src/ds"
import { ATALHOS } from "./atalhos"

/** O que as famílias procuram em cada época do ano. Fora dessas datas a faixa não aparece. */
export type Epoca = Readonly<{
  id: "natal" | "mudanca" | "aulas"
  /** Muda a cada época: tirar a faixa vale só para esta, neste ano. */
  chave: string
  titulo: string
  texto: string
  servicos: readonly Readonly<{
    nome: string
    destino: string
    imagem?: string
    icone?: NomeIcone
  }>[]
  pergunta: string
  desapego: boolean
}>

const imagem = (id: string) => ATALHOS.find((atalho) => atalho.id === id)?.imagem ?? ""

function negocios(categoria: string, termo = ""): string {
  const busca = new URLSearchParams({ categoria, ...(termo === "" ? {} : { q: termo }) })
  return `/negocios?${busca}`
}

const EPOCAS: Readonly<Record<Epoca["id"], Omit<Epoca, "id" | "chave">>> = {
  natal: {
    titulo: "O Natal está chegando",
    texto: "Quem trabalha com encomenda fecha a agenda cedo.",
    servicos: [
      { nome: "Bolos e doces", destino: negocios("alimentacao"), imagem: imagem("comida") },
      { nome: "Festa e decoração", destino: negocios("eventos_e_festas"), imagem: imagem("festa") },
      { nome: "Cabelo e unhas", destino: negocios("beleza"), imagem: imagem("beleza") },
    ],
    pergunta: "Quem ainda aceita encomenda para o Natal?",
    desapego: false,
  },
  mudanca: {
    titulo: "Época de mudança",
    texto: "Para quem está de saída, para quem chega e para quem quer trocar os móveis.",
    servicos: [
      { nome: "Frete", destino: negocios("mudanca_e_transporte"), imagem: imagem("frete") },
      {
        nome: "Montar móveis",
        destino: negocios("casa_e_reformas", "móveis"),
        imagem: imagem("conserto"),
      },
      { nome: "Faxina", destino: negocios("casa_e_reformas", "faxina"), imagem: imagem("faxina") },
    ],
    pergunta: "Quem faz o frete e monta os móveis no mesmo dia?",
    desapego: true,
  },
  aulas: {
    titulo: "Volta às aulas",
    texto: "Resolva antes da primeira semana, quando todo mundo procura junto.",
    servicos: [
      {
        nome: "Condução escolar",
        destino: negocios("mudanca_e_transporte", "escolar"),
        icone: "directions_bus",
      },
      {
        nome: "Reforço escolar",
        destino: negocios("educacao_e_aulas", "reforço"),
        icone: "school",
      },
      {
        nome: "Ajuste de uniforme",
        destino: negocios("casa_e_reformas", "costura"),
        icone: "checkroom",
      },
    ],
    pergunta: "Qual condução escolar vocês usam e indicam?",
    desapego: true,
  },
}

/** A época pela data do aparelho, com as mesmas datas do protótipo. */
export function epocaDe(hoje = new Date()): Epoca | null {
  /* mês e dia em um número só: 25 de dezembro vira 1225 */
  const dia = (hoje.getMonth() + 1) * 100 + hoje.getDate()
  const ano = hoje.getFullYear()
  const epoca = (id: Epoca["id"], chave: string, titulo = EPOCAS[id].titulo): Epoca => ({
    ...EPOCAS[id],
    id,
    chave: `epoca-${id}-${chave}`,
    titulo,
  })
  if (dia >= 1225) return epoca("mudanca", `${ano + 1}-1`)
  if (dia >= 1201) {
    const faltam = 1225 - dia
    return epoca(
      "natal",
      `${ano}`,
      faltam === 1 ? "Amanhã é Natal" : `Faltam ${faltam} dias para o Natal`,
    )
  }
  if (dia <= 114) return epoca("mudanca", `${ano}-1`)
  if (dia <= 220) return epoca("aulas", `${ano}-1`)
  if (dia >= 620 && dia <= 714) return epoca("mudanca", `${ano}-2`)
  if (dia >= 715 && dia <= 805) return epoca("aulas", `${ano}-2`)
  return null
}
