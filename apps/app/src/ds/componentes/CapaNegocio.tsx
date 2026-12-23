import type { CSSProperties, ReactNode } from "react"
import { cn } from "../cn"
import type { Midia } from "../midia"
import { Galeria } from "./Galeria"

/** Abertura da página do negócio: o trabalho dele de ponta a ponta, com o nome sobre a imagem. */
export function CapaNegocio({
  nome,
  fotos = [],
  altura,
  semFoto,
  aoAbrirFoto,
  aoFalharImagem,
  children,
}: {
  nome: string
  fotos?: Midia[]
  altura: number
  /** arte que entra quando não há foto */
  semFoto?: ReactNode
  aoAbrirFoto?: (indice: number) => void
  /** a URL da foto pode ter vencido: a prévia relê a ficha uma vez */
  aoFalharImagem?: () => void
  children?: ReactNode
}) {
  const comFotos = fotos.length > 0
  return (
    <header className="relative grid grid-cols-1 overflow-hidden bg-noite text-noite-foreground">
      <div className="min-w-0 [grid-area:1/1]">
        {comFotos ? (
          <Galeria
            fotos={fotos}
            altura={altura}
            cheia
            {...(aoAbrirFoto ? { aoAbrir: aoAbrirFoto } : {})}
            {...(aoFalharImagem ? { aoFalharImagem } : {})}
          />
        ) : (
          <div
            className="relative h-(--altura)"
            style={{ "--altura": `${altura}px` } as CSSProperties}
          >
            {semFoto}
          </div>
        )}
      </div>
      <div
        className={cn(
          "pointer-events-none relative z-2 min-w-0 self-end px-4 pt-16 pb-6 [grid-area:1/1]",
          comFotos
            ? "bg-linear-to-t from-noite via-noite/75 to-transparent"
            : /* a arte é clara: véu mais fechado, como no CartaoVitrine */
              "bg-linear-to-t from-noite via-noite/90 via-65% to-noite/70",
        )}
      >
        <h1
          className={cn(
            "disp font-extrabold text-balance wrap-break-word",
            nome.length > 34 ? "text-titulo-1" : "text-display",
          )}
        >
          {nome}
        </h1>
        {children}
      </div>
    </header>
  )
}
