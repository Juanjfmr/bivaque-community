import { useState } from "react"
import { Campo } from "./Campo"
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
