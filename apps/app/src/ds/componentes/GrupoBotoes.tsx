import { GrupoUnico, ItemUnico } from "../_primitivos/escolha"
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
  const caixa = cn(
    "inline-flex max-w-full flex-wrap rounded-folha bg-card p-1 shadow-[inset_0_0_0_1px_var(--bv-linha)]",
    className,
  )
  const itens = opcoes.map((o) => {
    const on = ativo(o.valor)
    const classe = cn(
      "toque inline-flex min-h-12 items-center justify-center gap-1 rounded-pilula px-4 py-2 text-corpo-p font-semibold wrap-break-word",
      on ? "bg-primary text-primary-foreground" : "text-foreground",
    )
    const miolo = (
      <>
        {o.icone && <Icon name={o.icone} fill={on} className="text-subtitulo" />}
        {o.rotulo}
      </>
    )
    return multiplo ? (
      <button
        key={o.valor}
        type="button"
        aria-pressed={on}
        onClick={() => {
          vibrar(6)
          onChange(o.valor)
        }}
        className={classe}
      >
        {miolo}
      </button>
    ) : (
      <ItemUnico key={o.valor} valor={o.valor} className={classe}>
        {miolo}
      </ItemUnico>
    )
  })
  return multiplo ? (
    // biome-ignore lint/a11y/useSemanticElements: grupo de botões de alternar
    <div role="group" aria-label={rotulo} className={caixa}>
      {itens}
    </div>
  ) : (
    <GrupoUnico
      valor={typeof valor === "string" ? valor : (valor[0] ?? null)}
      onChange={onChange}
      aria-label={rotulo}
      className={caixa}
    >
      {itens}
    </GrupoUnico>
  )
}
