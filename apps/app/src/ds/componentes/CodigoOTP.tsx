import { useId } from "react"
import { cn } from "../cn"
import { ErroDoCampo } from "./Campo"

/** Deixa só o que o código aceita: dígitos, ou letras e números na chave. */
export function limparCodigo(texto: string, chave = false, tamanho = 6) {
  return texto.replace(chave ? /[^A-Za-z0-9]/g : /\D/g, "").slice(0, tamanho)
}

/**
 * Código de dígitos (ou chave alfanumérica) num único campo, com preenchimento automático.
 * As casas são só o desenho: quem recebe foco, colagem e leitor de tela é o campo por cima.
 */
export function CodigoOTP({
  valor,
  alterar,
  erro,
  chave = false,
  tamanho = 6,
  rotulo,
  autoFocus = true,
  disabled,
}: {
  valor: string
  alterar: (s: string) => void
  erro?: string
  chave?: boolean
  /** quantos caracteres o código tem */
  tamanho?: number
  rotulo?: string
  autoFocus?: boolean
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="grid gap-2">
      <div className="relative w-full max-w-sm justify-self-center">
        <input
          type="text"
          value={valor}
          onChange={(ev) => alterar(limparCodigo(ev.target.value, chave, tamanho))}
          autoComplete={chave ? "off" : "one-time-code"}
          inputMode={chave ? "text" : "numeric"}
          autoCapitalize={chave ? "characters" : "off"}
          // biome-ignore lint/a11y/noAutofocus: o código é o único campo da tela
          autoFocus={autoFocus}
          disabled={disabled}
          aria-label={rotulo ?? (chave ? "Chave Familiar" : "Código de seis dígitos")}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? id : undefined}
          className="peer absolute inset-0 size-full bg-transparent text-center text-corpo-g text-transparent caret-transparent outline-none! selection:bg-transparent"
        />
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none flex peer-disabled:opacity-50",
            tamanho > 6 ? "gap-1" : "gap-2",
          )}
        >
          {Array.from({ length: tamanho }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: a casa é a posição
              key={i}
              className={cn(
                "num grid min-h-15 min-w-0 flex-1 place-items-center rounded-medio border border-contorno bg-card text-titulo-2 font-bold text-foreground",
                erro && "border-destructive",
                i === Math.min(valor.length, tamanho - 1) &&
                  "in-[.peer:focus~*]:outline-3 in-[.peer:focus~*]:outline-ring",
              )}
            >
              {valor[i]}
            </span>
          ))}
        </div>
      </div>
      <ErroDoCampo id={id} className="justify-self-center">
        {erro}
      </ErroDoCampo>
    </div>
  )
}
