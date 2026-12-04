import { type LocalizacaoPublica, lerEscolha } from "../../../../lib/geo/anuncio"
import { cepDoCorpo, MES_DA_MUDANCA, mesesDaMudanca } from "./_comum"

/**
 * O desapego de Mudança (V1-005): um desapego com mês previsto `MM/AAAA` e o endereço pela escolha
 * exato/aproximado do ADR-20261116. Este módulo só lê e valida o corpo; quem decide em última
 * instância é o banco (gatilho do mês, CHECK do endereço).
 *
 * Nenhum dia exato entra em lugar nenhum: o corpo não tem campo de dia e o mês que vale é um dos
 * 25 da janela (do corrente a 24 meses). O endereço escrito só é guardado quando a escolha é exata;
 * na aproximada ele é descartado aqui (e o CHECK `listings_moving_address_by_choice` recusa uma
 * escrita direta que tente guardá-lo).
 */

export type LeituraDaMudanca =
  | Readonly<{ tipo: "nenhuma" }>
  | Readonly<{ tipo: "invalida"; campo: string; mensagem: string }>
  | Readonly<{
      tipo: "mudanca"
      mes: string
      cep: string
      escolha: LocalizacaoPublica
      /** Só preenchido na escolha exata. */
      endereco: string | null
    }>

const ENDERECO_MIN = 3
const ENDERECO_MAX = 200

export function lerMudanca(corpo: Record<string, unknown>): LeituraDaMudanca {
  const bruto = corpo["mesDaMudanca"]
  if (bruto === undefined || bruto === null) return { tipo: "nenhuma" }
  if (
    typeof bruto !== "string" ||
    !MES_DA_MUDANCA.test(bruto) ||
    !mesesDaMudanca().includes(bruto)
  ) {
    return {
      tipo: "invalida",
      campo: "mesDaMudanca",
      mensagem: "Escolha o mês da mudança entre este mês e os próximos 24 meses.",
    }
  }
  const cep = cepDoCorpo(corpo["cep"])
  if (cep === null) {
    return { tipo: "invalida", campo: "cep", mensagem: "Informe o CEP de onde sai a mudança." }
  }
  const escolha = lerEscolha(corpo["localizacaoPublica"])
  if (escolha === null) {
    return {
      tipo: "invalida",
      campo: "localizacaoPublica",
      mensagem: "Escolha o local exato ou aproximado.",
    }
  }
  let endereco: string | null = null
  if (escolha === "exata") {
    const escrito = corpo["endereco"]
    const limpo = typeof escrito === "string" ? escrito.trim().replace(/\s+/g, " ") : ""
    if (limpo.length < ENDERECO_MIN || limpo.length > ENDERECO_MAX) {
      return {
        tipo: "invalida",
        campo: "endereco",
        mensagem: "Para mostrar o endereço exato, informe o endereço (até 200 caracteres).",
      }
    }
    endereco = limpo
  }
  return { tipo: "mudanca", mes: bruto, cep, escolha, endereco }
}
