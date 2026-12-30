import type { LugarDaFicha, LugarDaLista } from "@/lib/dados/lugares"
import { formatarTelefone } from "@/lib/dados/negocios"
import type { NomeIcone } from "@/src/ds"

/** A API corta cada bloco neste tamanho: com ele cheio, pode haver mais. */
export const LIMITE_POR_BLOCO = 20

/** "7", ou "20+" quando a lista veio cortada: a contagem nunca promete o total que não sabe. */
export function contagemDoBloco(quantos: number): string {
  return quantos >= LIMITE_POR_BLOCO ? `${LIMITE_POR_BLOCO}+` : String(quantos)
}

const SOLTAS = new Set(
  "a o as os e de da do das dos em no na para pra com um uma perto alguem bom boa preciso quero meu minha filho filha".split(
    " ",
  ),
)

/** As palavras que valem na busca, sem acento, para comparar e destacar. */
export function termosDaBusca(texto: string): string[] {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((palavra) => palavra !== "" && !SOLTAS.has(palavra))
}

/* "pediatria" acha pediatra; "hospitais" acha hospital */
const raiz = (palavra: string) =>
  palavra.length > 7
    ? palavra.slice(0, -2)
    : palavra.length > 4
      ? palavra.replace(/s$/, "")
      : palavra

function combina(texto: string, raizes: readonly string[]): boolean {
  const palavras = termosDaBusca(texto)
  return raizes.some((r) => r.length > 3 && palavras.some((palavra) => palavra.startsWith(r)))
}

/** O que o lugar faz numa linha: primeiro o que a pessoa procurou, depois quantas sobram. */
export function resumoDoLugar(lugar: LugarDaLista, termo: string, escolhida = ""): string {
  const raizes = termosDaBusca(termo).map(raiz)
  const pedida = lugar.faz.includes(escolhida)
    ? escolhida
    : lugar.faz.find((item) => combina(item, raizes))
  const faz =
    pedida === undefined ? lugar.faz : [pedida, ...lugar.faz.filter((item) => item !== pedida)]
  const sobra = faz.length - 2
  return faz.slice(0, 2).join(", ") + (sobra > 0 ? ` e mais ${sobra}` : "")
}

/** Pergunta de saúde ou escola: quem a responde vem antes do negócio que só tem a palavra no nome. */
export function lugaresAntesDosNegocios(
  termo: string,
  lugares: Readonly<{ quantos: number; porTipo: boolean }>,
  negocios: number,
): boolean {
  if (lugares.quantos === 0) return false
  return termosDaBusca(termo).map(raiz).includes("creche") || (lugares.porTipo && negocios < 4)
}

export function iconeDoLugar(lugar: LugarDaLista): NomeIcone {
  if (lugar.area === "school") return "school"
  if (lugar.tipo === "Farmácia") return "local_pharmacy"
  if (lugar.faz.length === 1 && /dent/i.test(lugar.faz[0] ?? "")) return "dentistry"
  return /^(Hospital|Pronto|Unidade|Posto)/.test(lugar.tipo) ? "medical_services" : "stethoscope"
}

/** As fontes que vieram com os lugares, sem repetir. */
export function fontesDosLugares(lugares: readonly LugarDaLista[]): string {
  return [...new Set(lugares.map((l) => l.fonte))].join("; ")
}

/** Rua e número, bairro e cidade numa linha; o que faltar sai. */
export function ondeFica(lugar: LugarDaFicha, cidade: string): string {
  return [lugar.endereco, lugar.bairro, cidade].filter(Boolean).join(", ")
}

/** O Maps procura pelo nome e endereço, só quando a pessoa toca; sem endereço, não há link. */
export function mapaDoLugar(lugar: LugarDaFicha, cidade: string): string | null {
  if (lugar.endereco === null) return null
  const busca = encodeURIComponent(`${lugar.nome}, ${ondeFica(lugar, cidade)}`)
  return `https://www.google.com/maps/search/?api=1&query=${busca}`
}

/** O telefone da base pública (8 a 13 dígitos, com ou sem 55), pronto para ler e discar. */
export function telefoneDoLugar(bruto: string | null): { visivel: string; href: string } | null {
  const digitos = (bruto ?? "").replace(/\D/g, "")
  if (digitos.length < 8) return null
  const gratuito = /^0?(800\d{7})$/.exec(digitos)?.[1]
  const nacional = gratuito ?? (digitos.length >= 12 ? digitos.replace(/^55/, "") : digitos)
  const visivel = nacional.length >= 10 ? formatarTelefone(`+55${nacional}`) : null
  if (visivel === null) return { visivel: digitos, href: `tel:${digitos}` }
  return { visivel, href: gratuito === undefined ? `tel:+55${nacional}` : `tel:0${gratuito}` }
}
