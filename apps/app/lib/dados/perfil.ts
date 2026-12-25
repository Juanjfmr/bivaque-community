import { FalhaDaApi, ler } from "../api/cliente"

/**
 * A porta do perfil de outra pessoa (F10), no molde das demais: fala só com
 * `/api/app/membros/<id>` e traduz o corpo para o que a tela desenha.
 *
 * O servidor devolve identidade e atividade — nome, bio, publicações e eventos
 * que o LEITOR pode ver — e a Força/OM que o dono ligou para exibir. Quem pode
 * ver a afiliação é decidido no servidor: `null` é "não mostrar", sem dizer por
 * quê. Ela só existe nesta leitura e só a tela de perfil a desenha
 * (BLOCK-AFFILIATION). A cidade é a que leitor e alvo têm em comum, e
 * `contaConfirmada` é só sim ou não: nível, método e contadores não existem aqui.
 */

export type PublicacaoDoPerfil = Readonly<{
  id: string
  texto: string
  criadaEm: string
}>

export type EventoDoPerfil = Readonly<{
  id: string
  titulo: string
  comecaEm: string
}>

/** Só o que o servidor liberou para este leitor; `null` não se explica na tela. */
export type AfiliacaoDoPerfil = Readonly<{
  armedForce: string | null
  om: string | null
}>

export type PerfilDeMembro = Readonly<{
  id: string
  nome: string
  bio: string
  cidade: string
  contaConfirmada: boolean
  publicacoes: readonly PublicacaoDoPerfil[]
  eventos: readonly EventoDoPerfil[]
  afiliacao: AfiliacaoDoPerfil
}>

type Corpo = Record<string, unknown>

function foraDoContrato(): FalhaDaApi {
  return new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

function exigirRegistro(valor: unknown): Corpo {
  if (valor === null || typeof valor !== "object" || Array.isArray(valor)) throw foraDoContrato()
  return valor as Corpo
}

function texto(valor: unknown): string {
  if (typeof valor !== "string") throw foraDoContrato()
  return valor
}

function booleano(valor: unknown): boolean {
  if (typeof valor !== "boolean") throw foraDoContrato()
  return valor
}

function textoOuNulo(valor: unknown): string | null {
  return valor === null ? null : texto(valor)
}

function lista<T>(valor: unknown, converter: (item: Corpo) => T): readonly T[] {
  if (!Array.isArray(valor)) throw foraDoContrato()
  return valor.map((item) => converter(exigirRegistro(item)))
}

/** O perfil que o leitor pode ver; invisível é 404 e a tela diz isso. */
export async function lerPerfilDeMembro(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<PerfilDeMembro> {
  const corpo = exigirRegistro(
    (await ler(`/api/app/membros/${encodeURIComponent(id)}`, opcoes))["membro"],
  )
  const afiliacao = exigirRegistro(corpo["afiliacao"])
  return {
    id: texto(corpo["id"]),
    nome: texto(corpo["nome"]),
    bio: texto(corpo["bio"]),
    cidade: texto(corpo["cidade"]),
    contaConfirmada: booleano(corpo["contaConfirmada"]),
    publicacoes: lista(corpo["publicacoes"], (linha) => ({
      id: texto(linha["id"]),
      texto: texto(linha["texto"]),
      criadaEm: texto(linha["criadaEm"]),
    })),
    eventos: lista(corpo["eventos"], (linha) => ({
      id: texto(linha["id"]),
      titulo: texto(linha["titulo"]),
      comecaEm: texto(linha["comecaEm"]),
    })),
    afiliacao: {
      armedForce: textoOuNulo(afiliacao["armedForce"]),
      om: textoOuNulo(afiliacao["om"]),
    },
  }
}
