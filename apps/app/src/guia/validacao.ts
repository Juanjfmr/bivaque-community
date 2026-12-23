import {
  CATEGORIAS_DO_GUIA,
  type CategoriaDoGuia,
  type DadosDaSugestao,
  type NovaSugestaoDoGuia,
} from "@/lib/dados/guia"

/**
 * As mesmas réguas que a rota do Guia aceita: o erro aparece ao lado do campo
 * antes do envio, e o que o servidor recusaria não sai pela rede.
 */
export const LIMITES_DO_GUIA = {
  nome: 120,
  descricaoDoLugar: 500,
  descricaoDaAtualizacao: 2000,
  referencia: 500,
  telefone: 30,
  site: 300,
} as const

const SITE = /^https?:\/\//
const TELEFONE = /^\+?[0-9() -]{8,30}$/

function tamanho(texto: string): number {
  return [...texto].length
}

export type CamposDoLugar = Readonly<{
  nome: string
  categoria: CategoriaDoGuia | ""
  descricao: string
  site: string
  telefone: string
}>

export const CAMPOS_DO_LUGAR_VAZIOS: CamposDoLugar = {
  nome: "",
  categoria: "",
  descricao: "",
  site: "",
  telefone: "",
}

export type ErrosDoLugar = Partial<Record<keyof CamposDoLugar, string>>

export function categoriaDoGuiaConhecida(valor: string): valor is CategoriaDoGuia {
  return (CATEGORIAS_DO_GUIA as readonly string[]).includes(valor)
}

export function errosDoLugar(campos: CamposDoLugar): ErrosDoLugar {
  const erros: ErrosDoLugar = {}
  const nome = campos.nome.trim()
  if (campos.nome.includes("\0") || tamanho(nome) < 2 || tamanho(nome) > LIMITES_DO_GUIA.nome) {
    erros.nome = "Informe o nome do lugar, com 2 a 120 caracteres."
  }
  if (!categoriaDoGuiaConhecida(campos.categoria)) {
    erros.categoria = "Escolha uma categoria."
  }
  if (
    campos.descricao.includes("\0") ||
    tamanho(campos.descricao.trim()) > LIMITES_DO_GUIA.descricaoDoLugar
  ) {
    erros.descricao = "A descrição pode ter até 500 caracteres."
  }
  const site = campos.site.trim()
  if (site !== "" && (!SITE.test(site) || tamanho(site) > LIMITES_DO_GUIA.site)) {
    erros.site = "O site precisa começar com http:// ou https://."
  }
  const telefone = campos.telefone.trim()
  if (telefone !== "" && !TELEFONE.test(telefone)) {
    erros.telefone = "Confira o telefone informado, com DDD."
  }
  return erros
}

export function dadosDoLugar(campos: CamposDoLugar): NovaSugestaoDoGuia {
  const categoria = categoriaDoGuiaConhecida(campos.categoria) ? campos.categoria : ("" as const)
  const site = campos.site.trim()
  const telefone = campos.telefone.trim()
  return {
    nome: campos.nome.trim(),
    // Quem chama já barrou categoria vazia em `errosDoLugar`; o cast só atravessa o tipo.
    categoria: categoria as CategoriaDoGuia,
    descricao: campos.descricao.trim(),
    ...(site === "" ? {} : { site }),
    ...(telefone === "" ? {} : { telefone }),
  }
}

export type CamposDaAtualizacao = Readonly<{ descricao: string; referencia: string }>

export const CAMPOS_DA_ATUALIZACAO_VAZIOS: CamposDaAtualizacao = { descricao: "", referencia: "" }

export type ErrosDaAtualizacao = Partial<Record<keyof CamposDaAtualizacao, string>>

export function errosDaAtualizacao(campos: CamposDaAtualizacao): ErrosDaAtualizacao {
  const erros: ErrosDaAtualizacao = {}
  const descricao = campos.descricao.trim()
  if (campos.descricao.includes("\0") || descricao.length < 1) {
    erros.descricao = "Descreva o que precisa mudar nesta referência."
  } else if (tamanho(descricao) > LIMITES_DO_GUIA.descricaoDaAtualizacao) {
    erros.descricao = "A descrição pode ter até 2000 caracteres."
  }
  if (
    campos.referencia.includes("\0") ||
    tamanho(campos.referencia.trim()) > LIMITES_DO_GUIA.referencia
  ) {
    erros.referencia = "A referência pode ter até 500 caracteres."
  }
  return erros
}

export function dadosDaAtualizacao(campos: CamposDaAtualizacao): DadosDaSugestao {
  return { descricao: campos.descricao.trim(), referencia: campos.referencia.trim() }
}

/** O site que pode virar link: só http/https, conferido pelo interpretador de endereços. */
export function siteSeguro(valor: string | null): string | null {
  if (valor === null) return null
  const limpo = valor.trim()
  if (limpo === "" || !SITE.test(limpo)) return null
  try {
    const url = new URL(limpo)
    return url.protocol === "http:" || url.protocol === "https:" ? limpo : null
  } catch {
    return null
  }
}

/** O número que pode virar ligação; nulo quando não parece telefone. */
export function telefoneLigavel(valor: string | null): string | null {
  if (valor === null) return null
  const limpo = valor.trim()
  if (!TELEFONE.test(limpo)) return null
  const digitos = limpo.replace(/[^\d+]/g, "")
  return digitos.replace(/\D/g, "").length >= 8 ? `tel:${digitos}` : null
}
