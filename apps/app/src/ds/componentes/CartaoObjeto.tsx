import { cn } from "../cn"

/** Nomes dos objetos em miniatura; as imagens são da tela, o Design System não as carrega. */
export type NomeObjeto =
  | "ar"
  | "conserto"
  | "faxina"
  | "comida"
  | "aparelho"
  | "usado"
  | "frete"
  | "festa"
  | "beleza"

/** Opção com objeto em miniatura: a imagem ocupa o cartão e o nome fica na base. */
export function CartaoObjeto({
  imagem,
  titulo,
  marcado,
  onClick,
}: {
  imagem: string
  titulo: string
  marcado?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={marcado ?? false}
      onClick={onClick}
      className={cn(
        "toque relative grid w-full grid-cols-1 overflow-hidden rounded-folha bg-cena text-left text-noite-foreground",
        marcado && "ring-3 ring-primary",
      )}
    >
      <img
        src={imagem}
        alt=""
        draggable={false}
        className={cn("mov absolute inset-0 size-full object-cover", marcado && "scale-110")}
      />
      {/* guarda a proporção 4:3 e deixa o cartão crescer com o nome */}
      <span aria-hidden="true" className="aspect-4/3 [grid-area:1/1]" />
      <span className="relative self-end [grid-area:1/1] bg-linear-to-t from-cena/85 to-transparent px-3 pt-6 pb-2 text-corpo-p font-semibold wrap-break-word">
        {titulo}
      </span>
    </button>
  )
}
