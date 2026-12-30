import { enviar, FalhaDaApi } from "../api/cliente"

export type RespostaDoCep =
  | Readonly<{ estado: "achado"; bairro: string }>
  | Readonly<{ estado: "outra-cidade"; cidade: string; uf: string | null; esperada: string }>
  | Readonly<{ estado: "sem-bairro" }>
  | Readonly<{ estado: "nao-encontrado" }>

/** Só os números, até oito. */
export function numerosDoCep(texto: string): string {
  return texto.replace(/\D/g, "").slice(0, 8)
}

/** `69078000` vira `69078-000`; pela metade, fica como está. */
export function cepComTraco(texto: string): string {
  const numeros = numerosDoCep(texto)
  return numeros.length > 5 ? `${numeros.slice(0, 5)}-${numeros.slice(5)}` : numeros
}

/** O bairro de um CEP. O servidor pergunta à fonte e não guarda o CEP. */
export async function buscarBairroPeloCep(cep: string): Promise<RespostaDoCep> {
  const corpo = await enviar("POST", "/api/app/cep", { cep })
  const texto = (chave: string) => {
    const valor = corpo[chave]
    return typeof valor === "string" && valor !== "" ? valor : null
  }
  const estado = corpo["estado"]
  if (estado === "nao-encontrado" || estado === "sem-bairro") return { estado }
  const bairro = texto("bairro")
  if (estado === "achado" && bairro !== null) return { estado, bairro }
  const cidade = texto("cidade")
  const esperada = texto("esperada")
  if (estado === "outra-cidade" && cidade !== null && esperada !== null) {
    return { estado, cidade, uf: texto("uf"), esperada }
  }
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

/** O que dizer quando o CEP não deu num bairro da cidade. */
export function mensagemDoCep(resposta: Exclude<RespostaDoCep, { estado: "achado" }>): string {
  if (resposta.estado === "outra-cidade") {
    const lugar = resposta.uf === null ? resposta.cidade : `${resposta.cidade}, ${resposta.uf}`
    return `Esse CEP é de ${lugar}. Aqui vale um CEP de ${resposta.esperada}.`
  }
  return resposta.estado === "sem-bairro"
    ? "Esse CEP não diz o bairro. Escreva o nome dele."
    : "Não achamos esse CEP. Confira os números ou escreva o bairro."
}

export function mensagemDaFalhaDoCep(falha: unknown): string {
  if (falha instanceof FalhaDaApi && falha.codigo === "limite") {
    return "Muitas buscas de CEP em pouco tempo. Escreva o bairro ou tente mais tarde."
  }
  if (falha instanceof FalhaDaApi && falha.codigo === "rede") {
    return "Sem conexão para procurar o CEP. Escreva o bairro ou tente de novo."
  }
  return "Não foi possível procurar o CEP agora. Escreva o bairro ou tente mais tarde."
}
