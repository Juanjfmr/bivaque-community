import { cn } from "../cn"
import { Icon, type NomeIcone } from "./Icon"

const TAMANHO = {
  /* sem foto, a caixa cresce com as iniciais a 200%, sem virar oval; com foto, a medida é fixa */
  p: {
    caixa: "min-h-9 min-w-9 aspect-square",
    foto: "size-9",
    texto: "text-corpo-p",
    icone: "text-titulo-3",
  },
  m: {
    caixa: "min-h-12 min-w-12 aspect-square",
    foto: "size-12",
    texto: "text-subtitulo",
    icone: "text-titulo-3",
  },
  g: {
    caixa: "min-h-18 min-w-18 aspect-square",
    foto: "size-18",
    texto: "text-titulo-1",
    icone: "text-display",
  },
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
        foto ? t.foto : t.caixa,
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
