import { FalhaDaApi } from "../api/cliente"

/** A foto local (data URL) no formato que as rotas recebem; formato de fora é recusa. */
export function fotoParaEnvio(dataUrl: string): Readonly<{ tipo: string; conteudo: string }> {
  const foto = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl)
  if (foto === null) throw new FalhaDaApi("invalido", 400)
  return { tipo: foto[1] as string, conteudo: foto[2] as string }
}
