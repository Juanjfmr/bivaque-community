export type SkeletonProps = {
  /** Forma do bloco: linha de texto, mídia no aspecto dado ou círculo de avatar. */
  forma?: "linha" | "midia" | "circulo"
  aspecto?: "4/3" | "16/9" | "3/2" | "1/1"
  /** Largura relativa da linha, para imitar o texto real. */
  largura?: "100%" | "75%" | "50%" | "33%"
}

export function Skeleton({ forma = "linha", aspecto = "4/3", largura = "100%" }: SkeletonProps) {
  return (
    <span
      className="bv-skeleton"
      data-forma={forma}
      data-aspecto={forma === "midia" ? aspecto : undefined}
      data-largura={forma === "linha" ? largura : undefined}
      aria-hidden="true"
    />
  )
}
