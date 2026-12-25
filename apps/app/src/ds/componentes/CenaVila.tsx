import type { CSSProperties } from "react"
import { cn } from "../cn"
import cedo from "../imagens/rua-cedo.webp"
import noite from "../imagens/rua-noite.webp"

/** Quanto o dia já clareou: 0 é noite fechada, 3 é o amanhecer. */
export type LuzDaVila = 0 | 1 | 2 | 3

const CLARIDADE = ["opacity-0", "opacity-20", "opacity-50", "opacity-100"] as const

/**
 * Cena da vila na entrada: a rua à noite que amanhece conforme a pessoa avança.
 * As medidas acompanham a largura do contêiner (`cqw`): a tela inteira mede
 * 222cqw de altura, o gramado termina em 138,8cqw e o chão em 167,5cqw. Quem
 * usa posiciona a cena por essas duas linhas. Decorativa: o leitor de tela a ignora.
 */
export function CenaVila({
  luz,
  aproximada = false,
  className,
  alturaDoTexto = 0,
}: {
  luz: LuzDaVila
  /** aproxima a câmera da casa da frente, na chegada */
  aproximada?: boolean
  className?: string
  /** altura do texto sobre a cena, em px; o `className` a lê em `--texto` */
  alturaDoTexto?: number
}) {
  const imagem =
    "absolute inset-x-0 top-[61.4cqw] h-[92.2cqw] w-full mask-t-from-70% mask-b-from-85%"
  return (
    <div
      className={cn("h-[222cqw] bg-cena", className)}
      style={{ "--texto": `${alturaDoTexto}px` } as CSSProperties}
      aria-hidden="true"
      data-luz-da-vila={luz}
    >
      <div
        className={cn(
          "mov absolute inset-0 origin-[52%_56%] duration-1000!",
          aproximada && "scale-120",
        )}
      >
        <img src={noite} alt="" loading="lazy" draggable={false} className={imagem} />
        <img
          src={cedo}
          alt=""
          loading="lazy"
          draggable={false}
          className={cn(imagem, "mov duration-1000!", CLARIDADE[luz])}
        />
      </div>
    </div>
  )
}
