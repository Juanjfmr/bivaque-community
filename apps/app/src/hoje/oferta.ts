import { textoComLink } from "@/src/navegacao/compartilhar"

/** F02/F07 — "O que tem hoje": as regras que a tela confere antes do servidor. */

export const TEXTO_MAXIMO = 80
export const PRECO_MAXIMO = 20

/** Oito dígitos seguidos, com ou sem separador, são telefone. O banco usa a mesma régua. */
export function temTelefone(texto: string): boolean {
  return /(\d[\s().+-]*){8,}/.test(texto)
}

export function erroDaOferta(texto: string, preco: string): string | null {
  if ([...texto.trim()].length < 5) return "Conte em poucas palavras o que você tem hoje."
  if (temTelefone(`${texto} ${preco}`)) return "Tire o telefone. As famílias chamam pelo botão."
  return null
}

type Oferta = Readonly<{ negocio: string; nome: string; texto: string; preco: string | null }>

/** Abre o WhatsApp para a pessoa escolher com quem falar; leva só a oferta e o link. */
export function linkParaMandar({ negocio, nome, texto, preco }: Oferta): string {
  const frase = `Hoje em ${nome}: ${[texto, preco].filter(Boolean).join(", ")}`
  const mensagem = textoComLink(frase, `/negocio/${encodeURIComponent(negocio)}`)
  return `https://wa.me/?text=${encodeURIComponent(mensagem)}`
}

export const pedidoDaOferta = (texto: string) => `Vi no Bivaque: ${texto}. Ainda tem?`

export const chaveDasOfertas = (escopo: string) => ["ofertas-de-hoje", escopo] as const
