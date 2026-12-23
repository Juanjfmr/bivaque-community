import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

const TAMANHO = {
  p: { caixa: "size-9", texto: "text-corpo-p", icone: "text-titulo-3" },
  m: { caixa: "size-12", texto: "text-subtitulo", icone: "text-titulo-3" },
  g: { caixa: "size-18", texto: "text-titulo-1", icone: "text-display" },
} as const

/** Avatar: a foto escolhida pela pessoa, as iniciais ou o ícone de pessoa para visitante. */
export function Avatar({
  iniciais,
  foto,
  icone = "person",
  tamanho = "m",
  nome,
  className,
}: {
  iniciais?: string
  foto?: string
  icone?: NomeIcone
  tamanho?: keyof typeof TAMANHO
  /** quando o avatar é a única forma de saber de quem se trata */
  nome?: string
  className?: string
}) {
  const t = TAMANHO[tamanho]
  return (
    <span
      className={cn(
        "disp grid flex-none place-items-center overflow-hidden rounded-pilula bg-primary font-bold text-primary-foreground",
        t.caixa,
        t.texto,
        className,
      )}
      {...(nome ? { role: "img", "aria-label": nome } : { "aria-hidden": true })}
    >
      {foto ? (
        <img src={foto} alt="" className="size-full object-cover" />
      ) : (
        iniciais || <Icon name={icone} className={cn("max-h-8 max-w-8", t.icone)} />
      )}
    </span>
  )
}
