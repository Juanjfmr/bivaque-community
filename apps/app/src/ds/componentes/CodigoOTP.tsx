import { useId } from "react"
import { cn } from "../cn"
import { ErroDoCampo } from "./Campo"

/** Deixa só o que o código aceita: dígitos, ou letras e números na chave. */
export function limparCodigo(texto: string, chave = false, tamanho = 6) {
  return texto.replace(chave ? /[^A-Za-z0-9]/g : /\D/g, "").slice(0, tamanho)
}

/** Código de 6 dígitos (ou chave alfanumérica) num único campo, com preenchimento automático. */
export function CodigoOTP({
  valor,
  alterar,
  erro,
  chave = false,
  rotulo,
  autoFocus = true,
  disabled,
}: {
  valor: string
  alterar: (s: string) => void
  erro?: string
  chave?: boolean
  rotulo?: string
  autoFocus?: boolean
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="grid gap-2">
      <input
        type="text"
        value={valor}
        onChange={(ev) => alterar(limparCodigo(ev.target.value, chave))}
        autoComplete="one-time-code"
        inputMode={chave ? "text" : "numeric"}
        autoCapitalize={chave ? "characters" : "off"}
        // biome-ignore lint/a11y/noAutofocus: o código é o único campo da tela
        autoFocus={autoFocus}
        disabled={disabled}
        aria-label={rotulo ?? (chave ? "Chave Familiar" : "Código de seis dígitos")}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? id : undefined}
        className={cn(
          "num min-h-15 w-full min-w-0 max-w-sm justify-self-center rounded-medio border border-contorno bg-card text-center text-titulo-2 font-bold tracking-[0.5em] text-foreground disabled:opacity-50",
          erro && "border-destructive",
        )}
      />
      <ErroDoCampo id={id} className="justify-self-center">
        {erro}
      </ErroDoCampo>
    </div>
  )
}
