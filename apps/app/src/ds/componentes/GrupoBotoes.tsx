import { cn } from "../cn"
import { vibrar } from "../tokens/toque"
import { Icon, type NomeIcone } from "./Icon"

export type OpcaoGrupo = {
  valor: string
  rotulo: string
  icone?: NomeIcone | undefined
}

/** Grupo de botões conectado: uma escolha ou várias. */
export function GrupoBotoes({
  opcoes,
  valor,
  onChange,
  multiplo = false,
  rotulo,
  className,
}: {
  opcoes: OpcaoGrupo[]
  valor: string | string[]
  onChange: (v: string) => void
  multiplo?: boolean
  rotulo: string
  className?: string
}) {
  const ativo = (v: string) => (Array.isArray(valor) ? valor.includes(v) : valor === v)
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: os dois papéis possíveis aceitam rótulo
    <div
      role={multiplo ? "group" : "radiogroup"}
      aria-label={rotulo}
      className={cn(
        "inline-flex flex-wrap rounded-pilula bg-card p-1 shadow-[inset_0_0_0_1px_var(--bv-linha)]",
        className,
      )}
    >
      {opcoes.map((o) => {
        const on = ativo(o.valor)
        return (
          <button
            key={o.valor}
            type="button"
            {...(multiplo ? { "aria-pressed": on } : { role: "radio", "aria-checked": on })}
            onClick={() => {
              vibrar(6)
              onChange(o.valor)
            }}
            className={cn(
              "toque inline-flex min-h-12 items-center justify-center gap-1.5 rounded-pilula px-4 text-corpo-p font-semibold whitespace-nowrap",
              on ? "bg-primary text-primary-foreground" : "text-foreground",
            )}
          >
            {o.icone && <Icon name={o.icone} fill={on} className="text-subtitulo" />}
            {o.rotulo}
          </button>
        )
      })}
    </div>
  )
}
