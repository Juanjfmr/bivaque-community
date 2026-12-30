import { CAMPOS_DO_PERFIL_VAZIOS, type CamposDoPerfil } from "./perfil"

/**
 * Rascunho do formulário de perfil: em memória, por conta. Outra conta no mesmo
 * aparelho não lê o texto da anterior; nada vai para armazenamento persistente.
 */
const rascunhos = new Map<string, CamposDoPerfil>()

function vazio(campos: CamposDoPerfil): boolean {
  return campos.nome === "" && campos.bio === "" && campos.bairro === undefined
}

export function lerRascunhoDoPerfil(escopo: string): CamposDoPerfil | undefined {
  return rascunhos.get(escopo)
}

export function guardarRascunhoDoPerfil(escopo: string, campos: CamposDoPerfil): void {
  if (vazio(campos)) {
    rascunhos.delete(escopo)
    return
  }
  rascunhos.set(escopo, {
    nome: campos.nome,
    bio: campos.bio,
    ...(campos.bairro === undefined ? {} : { bairro: campos.bairro }),
  })
}

export function limparRascunhoDoPerfil(escopo: string): void {
  rascunhos.delete(escopo)
}

export function limparRascunhosDoPerfil(): void {
  rascunhos.clear()
}

export function rascunhoDoPerfilVazio(): CamposDoPerfil {
  return CAMPOS_DO_PERFIL_VAZIOS
}
