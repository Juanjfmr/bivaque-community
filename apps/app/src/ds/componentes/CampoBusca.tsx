import { type KeyboardEventHandler, useRef } from "react"
import { cn } from "../cn"
import { BotaoIcone } from "./BotaoIcone"
import { useLigacaoDoCampo } from "./Campo"
import { Icon } from "./Icon"

/** Campo grande que abre a busca: o mesmo desenho do campo, como atalho. */
export function CampoBuscaBotao({
  texto,
  rotulo,
  onClick,
  className,
}: {
  texto: string
  rotulo: string
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      data-busca=""
      // O texto visível faz parte do nome acessível (WCAG 2.5.3).
      aria-label={`${texto} — ${rotulo}`}
      onClick={onClick}
      className={cn(
        "toque flex min-h-12 w-full min-w-0 items-center gap-3 rounded-pilula bg-card px-4 text-left text-corpo text-muted-foreground shadow-[inset_0_0_0_1px_var(--bv-linha)]",
        className,
      )}
    >
      <Icon name="search" className="text-foreground" />
      <span className="min-w-0 flex-1 wrap-break-word">{texto}</span>
    </button>
  )
}

export type PropsCampoBusca = {
  valor: string
  onChange: (v: string) => void
  onLimpar?: () => void
  onFalar?: () => void
  ouvindo?: boolean
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>
  placeholder?: string
  rotulo: string
  autoFocus?: boolean
  disabled?: boolean
  className?: string
  id?: string
}

/** Campo de busca com limpar e voz (quando o aparelho oferece reconhecimento). */
export function CampoBusca({
  valor,
  onChange,
  onLimpar,
  onFalar,
  ouvindo,
  onKeyDown,
  placeholder = "Buscar em tudo",
  rotulo,
  autoFocus,
  disabled,
  className,
  id,
}: PropsCampoBusca) {
  const campo = useRef<HTMLInputElement>(null)
  const ligacao = useLigacaoDoCampo({ id })
  return (
    <div
      data-busca=""
      className={cn(
        "flex min-h-12 items-center gap-2 rounded-pilula bg-card pr-0.5 pl-4 shadow-[inset_0_0_0_1px_var(--bv-linha)] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-2 has-[input:focus-visible]:outline-ring has-[input[aria-invalid=true]]:shadow-[inset_0_0_0_1px_var(--bv-perigo)]",
        className,
      )}
    >
      <Icon name="search" className="text-subtitulo text-muted-foreground" />
      <input
        ref={campo}
        {...ligacao}
        // biome-ignore lint/a11y/noAutofocus: só quando a tela pede, na busca que a pessoa abriu
        autoFocus={autoFocus}
        disabled={disabled}
        value={valor}
        onChange={(ev) => onChange(ev.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={rotulo}
        enterKeyHint="search"
        type="search"
        autoComplete="off"
        className="min-h-12 min-w-0 flex-1 bg-transparent text-corpo text-foreground outline-hidden placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:appearance-none"
      />
      {valor && (
        <BotaoIcone
          icone="close"
          rotulo="Limpar busca"
          className="text-muted-foreground"
          onClick={() => {
            onChange("")
            onLimpar?.()
            campo.current?.focus()
          }}
        />
      )}
      {onFalar && (
        <BotaoIcone
          icone="mic"
          rotulo={ouvindo ? "Parar de ouvir" : "Buscar por voz"}
          aria-pressed={ouvindo ?? false}
          preenchido={ouvindo}
          className={ouvindo ? "text-primary" : "text-muted-foreground"}
          onClick={onFalar}
        />
      )}
    </div>
  )
}
