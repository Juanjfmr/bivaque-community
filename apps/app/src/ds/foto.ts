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
/* Safari antigo ignora "image/webp" e devolve PNG: confere o tipo e cai para JPEG */
function codificar(fonte: CanvasImageSource, l: number, a: number, qualidade: number) {
  const tela = document.createElement("canvas")
  tela.width = Math.max(1, Math.round(l))
  tela.height = Math.max(1, Math.round(a))
  const pincel = tela.getContext("2d")
  if (!pincel) throw new Error(NAO_ABRIU)
  pincel.drawImage(fonte, 0, 0, tela.width, tela.height)
  const webp = tela.toDataURL("image/webp", qualidade)
  if (webp.startsWith("data:image/webp")) return webp
  /* JPEG não tem transparência: sem o fundo branco ela sairia preta */
  pincel.globalCompositeOperation = "destination-over"
  pincel.fillStyle = "white"
  pincel.fillRect(0, 0, tela.width, tela.height)
  return tela.toDataURL("image/jpeg", qualidade)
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
    const passos: [number, number][] = [
      [lado, 0.78],
      [lado, 0.6],
      [lado * 0.75, 0.55],
      [lado * 0.5, 0.5],
    ]
    /* JPEG pesa mais que WebP: continua encolhendo até caber */
    for (let menor = lado * 0.35; menor >= 32; menor *= 0.7) passos.push([menor, 0.5])
    for (const [tamanho, qualidade] of passos) {
      const escala = Math.min(1, tamanho / Math.max(l, a))
      const foto = codificar(fonte, l * escala, a * escala, qualidade)
      if (foto.length <= teto) return foto
    }
    throw new Error("Essa foto ficou grande demais. Tente outra.")
  } finally {
    soltar()
  }
}
