import type { NomeIcone } from "./componentes/Icon"
import type { NomeIlustracao } from "./componentes/Ilustracao"
import type { NomeForma } from "./formas"
import type { Midia } from "./midia"

/** Estado de horário: "Aberto" · " até 18h". */
export type Status = { forte: string; resto?: string | undefined; tom: "ok" | "fim" | "fe" }

export type Atributo = { texto: string; destaque?: boolean | undefined }

/** Quantas famílias indicam, já escrito ("3 famílias indicam"). */
export type Indicacoes = { rotulo: string; voce?: boolean | undefined }

/** O que o cartão sabe de um negócio. Nada de Força ou OM de quem indica. */
export type Negocio = {
  nome: string
  /** segmento ou tipo ("Ar-condicionado") */
  tipo: string
  bairro?: string | undefined
  fotos?: Midia[] | undefined
  icone?: NomeIcone | undefined
  forma?: NomeForma | undefined
  ilustracao?: NomeIlustracao | undefined
}
