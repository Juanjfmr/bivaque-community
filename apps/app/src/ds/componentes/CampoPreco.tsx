import { Campo } from "./Campo"
import { Entrada, type PropsEntrada } from "./Entrada"

/** Preço em reais inteiros; vazio vira doação. */
export function CampoPreco({
  id = "preco",
  valor,
  onChange,
  erro,
  onBlur,
  enterKeyHint = "next",
}: {
  id?: string
  valor: string
  onChange: (v: string) => void
  erro?: string
  onBlur?: () => void
  enterKeyHint?: PropsEntrada["enterKeyHint"]
}) {
  return (
    <Campo id={id} rotulo="Preço (R$)" erro={erro}>
      <div className="relative">
        <span
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-corpo text-muted-foreground"
          aria-hidden="true"
        >
          R$
        </span>
        <Entrada
          enterKeyHint={enterKeyHint}
          inputMode="numeric"
          placeholder="0 para doar"
          value={valor}
          onChange={(ev) => onChange(ev.target.value.replace(/\D/g, ""))}
          onBlur={onBlur}
          className="num pl-12"
        />
      </div>
    </Campo>
  )
}
