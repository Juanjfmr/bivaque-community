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
        "toque relative block aspect-4/3 w-full overflow-hidden rounded-folha bg-cena text-left text-noite-foreground",
        marcado && "ring-3 ring-primary",
      )}
    >
      <img
        src={imagem}
        alt=""
        draggable={false}
        className={cn("mov absolute inset-0 size-full object-cover", marcado && "scale-110")}
      />
      <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-cena/85 to-transparent px-3 pt-6 pb-2.5 text-corpo-p font-semibold">
        {titulo}
      </span>
    </button>
  )
}
