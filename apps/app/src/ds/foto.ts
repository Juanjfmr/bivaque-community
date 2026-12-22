/* Prepara qualquer foto do celular: abre, endireita, reduz e tira os dados de localização.
   Fotos HEIC (iPhone, alguns Samsung) dependem do decodificador do aparelho. */
const NAO_ABRIU = "Essa foto não abriu. Tente outra, ou tire uma foto da tela e use essa."
const ehHeic = (f: File) => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name)

type Fonte = { fonte: CanvasImageSource; l: number; a: number; soltar: () => void }
async function comoBitmap(b: Blob): Promise<Fonte> {
  const m = await createImageBitmap(b)
  return { fonte: m, l: m.width, a: m.height, soltar: () => m.close() }
}
/* abre formatos que só a imagem comum do aparelho entende */
async function comoImagem(b: Blob): Promise<Fonte> {
  const url = URL.createObjectURL(b)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (!img.naturalWidth) throw new Error(NAO_ABRIU)
    return {
      fonte: img,
      l: img.naturalWidth,
      a: img.naturalHeight,
      soltar: () => URL.revokeObjectURL(url),
    }
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}
export async function reduzirFoto(arquivo: File, lado = 720, teto = 230000) {
  if (!ehHeic(arquivo) && arquivo.type && !arquivo.type.startsWith("image/"))
    throw new Error("Escolha uma foto.")
  const tentativas = [() => comoBitmap(arquivo), () => comoImagem(arquivo)]
  let aberta: Fonte | null = null
  for (const abrir of tentativas) {
    aberta = await abrir().catch(() => null)
    if (aberta) break
  }
  if (!aberta) throw new Error(NAO_ABRIU)
  const { fonte, l, a, soltar } = aberta
  try {
    /* se ainda ficar pesada, diminui sozinha em vez de recusar */
    let melhor = ""
    const passos: [number, number][] = [
      [lado, 0.78],
      [lado, 0.6],
      [lado * 0.75, 0.55],
      [lado * 0.5, 0.5],
    ]
    for (const [tamanho, qualidade] of passos) {
      const escala = Math.min(1, tamanho / Math.max(l, a))
      const tela = document.createElement("canvas")
      tela.width = Math.max(1, Math.round(l * escala))
      tela.height = Math.max(1, Math.round(a * escala))
      const pincel = tela.getContext("2d")
      if (!pincel) throw new Error(NAO_ABRIU)
      pincel.drawImage(fonte, 0, 0, tela.width, tela.height)
      melhor = tela.toDataURL("image/webp", qualidade)
      if (melhor.length < teto) break
    }
    return melhor
  } finally {
    soltar()
  }
}
