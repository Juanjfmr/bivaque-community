/** Cartão alto do mural de negócios: iniciais no lugar da foto, nome e tipo na base. */
export function CartaoMural({
  iniciais,
  nome,
  tipo,
  onClick,
}: {
  iniciais: string
  nome: string
  tipo: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="toque relative flex min-h-44 min-w-0 flex-col justify-end overflow-hidden rounded-folha bg-noite p-3 text-left text-noite-foreground"
    >
      <span
        aria-hidden="true"
        className="disp absolute top-3 left-3 text-display font-extrabold text-ceu"
      >
        {iniciais}
      </span>
      <b className="text-corpo leading-5 wrap-break-word">{nome}</b>
      <span className="text-rotulo font-normal opacity-80 wrap-break-word">{tipo}</span>
    </button>
  )
}
