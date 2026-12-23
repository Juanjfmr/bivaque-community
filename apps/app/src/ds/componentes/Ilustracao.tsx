/* Ilustrações do Bivaque (objetos, sem rosto), vindas da versão aprovada do protótipo.
   O desenho mora no sprite externo ilustracoes.svg; as cores vêm dos tokens --bv-il-*. */
import ilustracoesUrl from "../ilustracoes.svg?url"

export const ILUSTRACOES = [
  "saude",
  "escola",
  "casa",
  "carro",
  "pets",
  "tecnica",
  "comida",
  "docs",
  "mudanca",
  "lab",
  "farmacia",
  "festas",
  "beleza",
  "imoveis",
  "busca",
] as const

export type NomeIlustracao = (typeof ILUSTRACOES)[number]

export function Ilustracao({ id, className }: { id: NomeIlustracao; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true">
      <use href={`${ilustracoesUrl}#il-${id}`} />
    </svg>
  )
}
