import type { ReactNode } from "react"
import { cn } from "../cn"
import { BotaoNome } from "./BotaoNome"
import { Icon } from "./Icon"
import { NumeroAnimado } from "./NumeroAnimado"

/** Resposta de uma pergunta: quem, quando, texto, negócio citado e o botão Útil. */
export function CartaoResposta({
  quem,
  onQuem,
  ha,
  txt,
  uteis,
  util,
  enviando,
  onUtil,
  citacao,
  menu,
  className,
  children,
}: {
  quem: string
  /** abre o perfil de quem respondeu; sem ele o nome é só texto */
  onQuem?: (() => void) | undefined
  ha: string
  txt: string
  uteis: number
  util?: boolean
  enviando?: boolean
  onUtil?: () => void
  citacao?: ReactNode
  menu?: ReactNode
  className?: string
  children?: ReactNode
}) {
  return (
    <article
      className={cn(
        "rounded-folha px-4 pt-2 pb-3",
        enviando ? "bg-secondary/55" : "bg-card",
        className,
      )}
    >
      <div className="-mr-2 flex items-center gap-2 text-rotulo font-normal text-muted-foreground">
        <span
          className="grid size-8 flex-none place-items-center rounded-pilula bg-secondary text-secondary-foreground"
          aria-hidden="true"
        >
          <Icon name="family_restroom" className="max-h-6 max-w-6 text-corpo" />
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
          {onQuem ? (
            <BotaoNome nome={quem} onClick={onQuem} />
          ) : (
            <b className="min-w-0 font-semibold wrap-break-word text-foreground">{quem}</b>
          )}
          <span>{enviando ? "Enviando…" : ha}</span>
        </div>
        {menu}
      </div>
      <p className="mt-1 max-w-[62ch] text-corpo whitespace-pre-wrap wrap-break-word">{txt}</p>
      {citacao}
      {onUtil && (
        <button
          type="button"
          aria-pressed={!!util}
          onClick={onUtil}
          className={cn(
            "toque mt-1 -mb-2 -ml-2 flex min-h-12 items-center gap-1 rounded-pilula px-3 text-corpo-p font-semibold",
            util ? "text-primary" : "text-muted-foreground",
          )}
        >
          <Icon name="thumb_up" fill={util ?? false} className="text-subtitulo" />
          Útil · <NumeroAnimado valor={uteis} />
        </button>
      )}
      {children}
    </article>
  )
}
