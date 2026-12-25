import { useState } from "react"
import { Campo, ErroDoCampo } from "./Campo"
import { Entrada, type PropsEntrada } from "./Entrada"

/** Reais inteiros a partir do que foi digitado ou colado: "1.500,00" vira "1500". Os centavos
 *  (depois da vírgula, ou de um ponto com 1 ou 2 dígitos no fim) são descartados. */
export function limparPreco(texto: string) {
  const inteiro = (texto.split(",")[0] ?? "").replace(/[^\d.]/g, "").replace(/\.\d{0,2}$/, "")
  return inteiro.replace(/\D/g, "")
}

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
  /* o texto guarda a vírgula enquanto se digita; para fora só saem os reais */
  const [texto, setTexto] = useState(valor)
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
          value={limparPreco(texto) === valor ? texto : valor}
          onChange={(ev) => {
            const novo = ev.target.value.replace(/[^\d.,]/g, "")
            setTexto(novo)
            onChange(limparPreco(novo))
          }}
          onBlur={() => {
            setTexto(valor)
            onBlur?.()
          }}
          className="num pl-12"
        />
      </div>
    </Campo>
  )
}

/** Reais e centavos como a pessoa digita: milhar com ponto, centavos só depois da vírgula.
 *  O valor que sai não tem ponto: "1.250,5" vira "1250,5". */
export function precoDigitado(texto: string, maximo = 7): string {
  const [reais = "", ...resto] = texto.replace(/[^\d,]/g, "").split(",")
  const inteiro = reais.replace(/^0+(?=\d)/, "").slice(0, maximo)
  if (resto.length === 0) return inteiro
  return `${inteiro === "" ? "0" : inteiro},${resto.join("").slice(0, 2)}`
}

export function precoComMilhar(valor: string): string {
  const [reais = "", centavos] = valor.split(",")
  const inteiro = reais.replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  return centavos === undefined ? inteiro : `${inteiro},${centavos}`
}

/** O preço em destaque, no centro do anúncio. */
export function PrecoGrande({
  id = "preco",
  valor,
  onChange,
  erro,
}: {
  id?: string
  valor: string
  onChange: (v: string) => void
  erro?: string | undefined
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label
        htmlFor={id}
        className="flex min-h-20 items-center gap-2 rounded-grande bg-card px-4 shadow-[inset_0_0_0_1px_var(--bv-linha)] focus-within:shadow-[inset_0_0_0_2px_var(--bv-primaria)]"
      >
        <span className="text-titulo-3 text-muted-foreground" aria-hidden="true">
          R$
        </span>
        <input
          id={id}
          aria-label="Preço em reais"
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? `${id}-erro` : undefined}
          inputMode="decimal"
          enterKeyHint="next"
          autoComplete="off"
          placeholder="0"
          value={precoComMilhar(valor)}
          onChange={(ev) => onChange(precoDigitado(ev.target.value))}
          className="num disp w-full min-w-0 flex-1 bg-transparent text-display outline-hidden placeholder:text-muted-foreground/50"
        />
      </label>
      <ErroDoCampo id={`${id}-erro`}>{erro}</ErroDoCampo>
    </div>
  )
}
