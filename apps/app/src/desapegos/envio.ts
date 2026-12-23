import { publicarDesapego } from "@/lib/dados/criar"
import { type EdicaoDoDesapego, editarDesapego } from "@/lib/dados/mercado"
import type { GuardaDeEnvio } from "@/src/perguntas/envio"
import { type CamposDoDesapego, camposIguais } from "./formulario"

/** Os campos comuns que criar e editar mandam ao servidor, já normalizados. */
export type DadosDoFormularioDeDesapego = Readonly<{
  titulo: string
  bairro: string
  preco: string
  descricao: string
  categoria: string
  condicao: string
  retirada: string
  disponivelAte: string
}>

export type EnvioDoDesapego =
  | Readonly<{ tipo: "publicado"; id: string; jaExistia?: true }>
  | Readonly<{ tipo: "falha"; mensagem: string }>
  | Readonly<{ tipo: "ignorado" }>

export type EnvioPublicado = Readonly<{ chave: string; campos: CamposDoDesapego }>

/**
 * A repetição só vale como o mesmo envio quando a chave e os campos batem com
 * os do envio que se perdeu; sem esse registro, não dá para saber.
 */
export function repeticaoConfere(
  enviado: EnvioPublicado | null,
  chave: string,
  campos: CamposDoDesapego,
): boolean {
  return enviado !== null && enviado.chave === chave && camposIguais(enviado.campos, campos)
}

/**
 * Publica um desapego sob a trava de envio. O segundo toque enquanto o
 * primeiro está em curso é ignorado, e a falha só devolve a mensagem: o texto
 * e o rascunho continuam como estavam.
 */
export async function publicarDesapegoComGuarda({
  guarda,
  dados,
  chave,
  foto,
  publicar = publicarDesapego,
  mensagem,
}: {
  guarda: GuardaDeEnvio
  dados: DadosDoFormularioDeDesapego
  chave: string
  foto: string
  publicar?: (
    dados: Parameters<typeof publicarDesapego>[0],
  ) => Promise<{ id: string; jaExistia: boolean } | string>
  mensagem: (falha: unknown) => string
}): Promise<EnvioDoDesapego> {
  const resultado = await guarda.executar(() => publicar({ ...dados, chave, foto }))
  if (resultado.tipo === "ignorado") return { tipo: "ignorado" }
  if (resultado.tipo === "falha") return { tipo: "falha", mensagem: mensagem(resultado.falha) }
  const publicado = resultado.valor
  if (typeof publicado === "string") return { tipo: "publicado", id: publicado }
  return {
    tipo: "publicado",
    id: publicado.id,
    ...(publicado.jaExistia ? { jaExistia: true as const } : {}),
  }
}

/** Edita o próprio desapego sob a mesma trava; sem foto nova, a foto atual fica. */
export async function editarDesapegoComGuarda({
  guarda,
  id,
  dados,
  foto,
  editar = editarDesapego,
  mensagem,
}: {
  guarda: GuardaDeEnvio
  id: string
  dados: DadosDoFormularioDeDesapego
  foto?: string | undefined
  editar?: (id: string, dados: EdicaoDoDesapego) => Promise<void>
  mensagem: (falha: unknown) => string
}): Promise<EnvioDoDesapego> {
  const resultado = await guarda.executar(() => editar(id, { ...dados, ...(foto ? { foto } : {}) }))
  if (resultado.tipo === "ignorado") return { tipo: "ignorado" }
  if (resultado.tipo === "enviado") return { tipo: "publicado", id }
  return { tipo: "falha", mensagem: mensagem(resultado.falha) }
}
