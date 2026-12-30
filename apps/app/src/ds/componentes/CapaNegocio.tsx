import type { CSSProperties, ReactNode } from "react"
import { cn } from "../cn"
import type { NomeForma } from "../formas"
import type { Midia } from "../midia"
import { ArteNome, coresDoNome } from "./ArteNome"
import { Galeria } from "./Galeria"
import type { NomeIcone } from "./Icon"

/** Abertura da página do negócio: o trabalho dele de ponta a ponta, ou um cartaz com as iniciais. */
export function CapaNegocio({
  nome,
  fotos = [],
  altura,
  arte,
  aoAbrirFoto,
  aoFalharImagem,
  children,
}: {
  nome: string
  fotos?: Midia[]
  altura: number
  /** sem foto, o cartaz usa a cor do negócio e a forma da categoria */
  arte: { id: string; forma?: NomeForma; icone?: NomeIcone }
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
            className="relative h-full min-h-(--altura)"
            style={{ "--altura": `${altura}px` } as CSSProperties}
          >
            <ArteNome {...arte} nome={nome} cartaz className="absolute inset-0" />
          </div>
        )}
      </div>
      <div
        className={cn(
          "pointer-events-none relative z-2 min-w-0 self-end px-4 pb-6 before:block before:content-[''] [grid-area:1/1]",
          /* no cartaz, o respiro passa das iniciais: nome comprido aumenta a capa, não encosta nelas */
          comFotos
            ? "bg-linear-to-t from-noite via-noite/75 to-transparent before:h-28"
            : "before:h-46",
        )}
        /* sobre o cartaz, a letra é a do par de cores do negócio: contraste garantido sem véu */
        style={comFotos ? undefined : { color: coresDoNome(arte.id).color }}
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
