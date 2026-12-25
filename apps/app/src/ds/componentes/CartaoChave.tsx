import { Botao } from "./Botao"
import { Icon } from "./Icon"

/** Convite para a família, no desenho de um bilhete destacável. */
export function CartaoChave({
  titulo,
  texto,
  acao,
  onAcao,
}: {
  titulo: string
  texto: string
  acao: string
  onAcao: () => void
}) {
  return (
    <section
      aria-label={titulo}
      className="relative overflow-hidden rounded-folha bg-primary text-primary-foreground"
    >
      <div className="flex items-start gap-3 px-4 pt-4 pb-3">
        <span
          aria-hidden="true"
          className="grid size-10 flex-none place-items-center rounded-pilula bg-ceu text-ceu-foreground"
        >
          <Icon name="key" fill className="text-titulo-3" />
        </span>
        <div className="min-w-0 flex-1 wrap-break-word">
          <h3 className="disp text-subtitulo">{titulo}</h3>
          <p className="mt-0.5 text-corpo-p">{texto}</p>
        </div>
      </div>
      <div className="relative mx-3 border-t border-dashed border-primary-foreground/40">
        <span
          aria-hidden="true"
          className="absolute top-0 -left-3 size-4 -translate-x-1/2 -translate-y-1/2 rounded-pilula bg-background"
        />
        <span
          aria-hidden="true"
          className="absolute top-0 -right-3 size-4 translate-x-1/2 -translate-y-1/2 rounded-pilula bg-background"
        />
      </div>
      <div className="px-4 py-3">
        <Botao cheio icone="person_add" variante="contorno" onClick={onAcao}>
          {acao}
        </Botao>
      </div>
    </section>
  )
}
