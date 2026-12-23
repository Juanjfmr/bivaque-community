import { createHash, randomUUID } from "node:crypto"
import { clienteDeServicoOuNulo } from "../app-api/rota-do-app"
import { BUCKET_FOTOS_DAS_SUGESTOES, MAX_FOTO_DA_SUGESTAO } from "../providers/sugestoes-negocio"
import { sanitizeImage } from "./sanitize-image"

export type ResultadoDaFotoDaSugestao =
  | Readonly<{ ok: true; id: string }>
  | Readonly<{ ok: false; motivo: "invalida" | "indisponivel" }>

/** A SEC-006 deixou só o serviço gravando a imagem; o vínculo prova a sessão conferida antes. */
export async function guardarFotoDaSugestao(
  usuarioId: string,
  foto: File,
): Promise<ResultadoDaFotoDaSugestao> {
  let imagem: Buffer
  try {
    imagem = await sanitizeImage(foto, MAX_FOTO_DA_SUGESTAO)
  } catch {
    return { ok: false, motivo: "invalida" }
  }
  const servico = clienteDeServicoOuNulo()
  if (!servico) return { ok: false, motivo: "indisponivel" }
  const id = randomUUID()
  const vinculo = createHash("sha256")
    .update(usuarioId + id)
    .digest("hex")
  const upload = await servico.storage.from(BUCKET_FOTOS_DAS_SUGESTOES).upload(id, imagem, {
    cacheControl: "0",
    contentType: foto.type,
    metadata: { suggestionBinding: vinculo },
    upsert: false,
  })
  if (upload.error) return { ok: false, motivo: "indisponivel" }
  return { ok: true, id }
}

/** Apaga só o objeto que a rota enviou e o envio recusou; falha fica para o worker de limpeza. */
export async function apagarFotoDaSugestao(id: string): Promise<void> {
  const servico = clienteDeServicoOuNulo()
  if (!servico) return
  try {
    await servico.storage.from(BUCKET_FOTOS_DAS_SUGESTOES).remove([id])
  } catch {
    // O objeto órfão continua coberto por list_provider_suggestion_photo_removals.
  }
}
