import { publicarDesapego } from "@/lib/dados/criar"
import { type EdicaoDoDesapego, editarDesapego } from "@/lib/dados/mercado"
import type { GuardaDeEnvio } from "@/src/perguntas/envio"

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
  | Readonly<{ tipo: "publicado"; id: string }>
  | Readonly<{ tipo: "falha"; mensagem: string }>
  | Readonly<{ tipo: "ignorado" }>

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
  publicar?: (dados: Parameters<typeof publicarDesapego>[0]) => Promise<string>
  mensagem: (falha: unknown) => string
}): Promise<EnvioDoDesapego> {
  const resultado = await guarda.executar(() => publicar({ ...dados, chave, foto }))
  if (resultado.tipo === "ignorado") return { tipo: "ignorado" }
  if (resultado.tipo === "enviado") return { tipo: "publicado", id: resultado.valor }
  return { tipo: "falha", mensagem: mensagem(resultado.falha) }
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
