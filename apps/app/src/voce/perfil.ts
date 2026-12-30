import { detectCep, detectCpf } from "@bivaque/domain"
import { bairroEscrito } from "@/src/entrada/bairros"

/** Regras do formulário de perfil: as mesmas da tela antiga, antecipadas para resposta rápida. */
export type CamposDoPerfil = Readonly<{
  nome: string
  bio: string
  /** Ausente é "não mexeu"; vazio apaga. O bairro é privado da própria pessoa. */
  bairro?: string | undefined
}>
export type ErrosDoPerfil = Readonly<Partial<Record<keyof CamposDoPerfil, string>>>

export const CAMPOS_DO_PERFIL_VAZIOS: CamposDoPerfil = { nome: "", bio: "" }

export function nomeNormalizado(bruto: string): string {
  return bruto.trim().replace(/\s+/g, " ")
}

export function validarNomeDoPerfil(bruto: string): string | null {
  const nome = nomeNormalizado(bruto)
  if (nome.length < 2) return "Digite pelo menos 2 letras."
  if (nome.length > 80) return "Use até 80 caracteres no nome."
  if (detectCpf(nome)) return "O nome não pode conter um CPF."
  if (detectCep(nome)) return "O nome não pode conter um CEP."
  return null
}

export function validarBioDoPerfil(bruto: string): string | null {
  const bio = bruto.trim()
  if (bio.length > 300) return "A apresentação deve ter no máximo 300 caracteres."
  if (detectCpf(bio)) return "A apresentação não pode conter um CPF."
  if (detectCep(bio)) return "A apresentação não pode conter um CEP."
  return null
}

export function validarBairroDoPerfil(bruto: string | undefined): string | null {
  if (bruto === undefined || bruto.trim() === "" || bairroEscrito(bruto) !== "") return null
  return "Escreva o nome do bairro, sem CEP."
}

/** O que vai ao servidor: `undefined` não manda nada e `null` apaga. */
export function bairroParaEnvio(bruto: string | undefined): string | null | undefined {
  if (bruto === undefined) return undefined
  return bruto.trim() === "" ? null : bairroEscrito(bruto)
}

export function errosDoPerfil(campos: CamposDoPerfil): ErrosDoPerfil {
  const nome = validarNomeDoPerfil(campos.nome)
  const bio = validarBioDoPerfil(campos.bio)
  const bairro = validarBairroDoPerfil(campos.bairro)
  return {
    ...(nome === null ? {} : { nome }),
    ...(bio === null ? {} : { bio }),
    ...(bairro === null ? {} : { bairro }),
  }
}

export function primeiroErroDoPerfil(erros: ErrosDoPerfil): string {
  return erros.nome ?? erros.bairro ?? erros.bio ?? ""
}

export function bioNormalizada(bruto: string): string {
  return bruto.trim()
}

export function camposDoPerfilDe(
  perfil: Readonly<{ nome: string; bio: string | null }>,
): CamposDoPerfil {
  return { nome: perfil.nome, bio: perfil.bio ?? "" }
}

/**
 * Converte a prévia da foto (data URL) em arquivo para o envio multipart. Prévia
 * torta não vira foto: devolve `undefined` e a tela pede outra imagem.
 */
export function arquivoDaFotoDaConta(previa: string): File | undefined {
  const partes = /^data:(image\/(?:jpeg|png|webp));base64,([\s\S]+)$/.exec(previa)
  if (partes === null) return undefined
  const tipo = partes[1] ?? "image/jpeg"
  try {
    const binario = atob(partes[2] ?? "")
    const bytes = new Uint8Array(binario.length)
    for (let indice = 0; indice < binario.length; indice += 1) {
      bytes[indice] = binario.charCodeAt(indice)
    }
    const extensao = tipo === "image/png" ? "png" : tipo === "image/webp" ? "webp" : "jpg"
    return new File([bytes], `avatar.${extensao}`, { type: tipo })
  } catch {
    return undefined
  }
}
