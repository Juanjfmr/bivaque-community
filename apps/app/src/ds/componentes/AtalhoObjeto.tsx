import { cn } from "../cn"
import { Icon } from "./Icon"

/** Atalho com o objeto em miniatura, para grade de quatro colunas. Tocar de novo solta. */
export function AtalhoObjeto({
  imagem,
  titulo,
  marcado,
  apagado,
  onClick,
}: {
  imagem: string
  titulo: string
  marcado?: boolean
  apagado?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={marcado ?? false}
      onClick={onClick}
      className="toque flex min-w-0 flex-col items-center rounded-grande"
    >
      <span
        className={cn(
          "relative block aspect-square w-full overflow-hidden rounded-grande bg-cena",
          marcado && "ring-3 ring-primary",
        )}
      >
        <img
          src={imagem}
          alt=""
          draggable={false}
          className={cn(
            "mov size-full object-cover",
            marcado ? "scale-120" : "scale-110",
            apagado && "opacity-55",
          )}
        />
        {marcado && (
          <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-pilula bg-ceu text-ceu-foreground">
            <Icon name="close" className="max-h-4 max-w-4 text-corpo-p" />
          </span>
        )}
      </span>
      <span className="mt-1 min-h-8 max-w-full text-center text-legenda font-semibold text-balance wrap-break-word">
        {titulo}
      </span>
    </button>
  )
}
