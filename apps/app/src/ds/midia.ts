/** Foto ou vídeo de um negócio ou desapego. A tela entrega o endereço já resolvido. */
export type Midia = {
  tipo: "foto" | "video"
  src: string
  /** quadro de capa do vídeo */
  poster?: string | undefined
  largura: number
  altura: number
  /** cor média, enquanto a imagem não chega */
  cor?: string | undefined
  /** segundos */
  duracao?: number | undefined
  /** aviso de conteúdo sensível */
  aviso?: boolean | undefined
  /** arquivo WebVTT */
  legendas?: string | undefined
}

export function emPe(m: Pick<Midia, "largura" | "altura">) {
  return m.altura > m.largura
}

/** Até onde a foto ampliada anda: metade do que sobra para cada lado. */
export function limitarArrasto(v: number, lado: number, zoom: number) {
  return Math.sign(v) * Math.min(Math.abs(v), (lado * (zoom - 1)) / 2)
}

export function duracaoCurta(segundos: number) {
  const s = Math.max(0, Math.round(segundos))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}
