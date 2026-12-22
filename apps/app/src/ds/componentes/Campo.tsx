import { createContext, type ReactNode, useContext } from "react"
import { cn } from "../cn"
import { Icon } from "./Icon"

type Ligacao = { id: string; descritoPor: string | undefined; invalido: boolean }

const CampoContexto = createContext<Ligacao | null>(null)

/** Atributos que um controle dentro de `Campo` recebe sozinho. */
export function useLigacaoDoCampo(props: {
  id?: string | undefined
  "aria-describedby"?: string | undefined
  "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling" | undefined
}) {
  const campo = useContext(CampoContexto)
  const descritoPor = [props["aria-describedby"], campo?.descritoPor].filter(Boolean).join(" ")
  return {
    id: props.id ?? campo?.id,
    "aria-describedby": descritoPor || undefined,
    "aria-invalid": props["aria-invalid"] ?? (campo?.invalido || undefined),
  }
}

/** Mensagem de erro anunciada, sempre com ícone e texto. */
export function ErroDoCampo({
  id,
  children,
  className,
}: {
  id?: string | undefined
  children?: ReactNode
  className?: string
}) {
  if (!children) return null
  return (
    <p
      id={id}
      role="alert"
      className={cn("flex items-start gap-1 text-corpo-p text-fechado", className)}
    >
      <Icon name="error" className="text-corpo-p" />
      <span>{children}</span>
    </p>
  )
}

/** Campo completo: rótulo, ajuda, erro e contador ao redor de um controle. */
export function Campo({
  id,
  rotulo,
  ajuda,
  erro,
  contador,
  opcional,
  className,
  children,
}: {
  id: string
  rotulo: string
  ajuda?: string | undefined
  erro?: string | undefined
  contador?: ReactNode
  opcional?: boolean | undefined
  className?: string
  children: ReactNode
}) {
  const descritoPor = [ajuda && `${id}-ajuda`, erro && `${id}-erro`].filter(Boolean).join(" ")
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)} data-invalid={erro ? true : undefined}>
      <label htmlFor={id} className="text-corpo-p font-semibold">
        {rotulo}
        {opcional && <span className="font-normal text-muted-foreground"> (opcional)</span>}
      </label>
      <CampoContexto value={{ id, descritoPor: descritoPor || undefined, invalido: !!erro }}>
        {children}
      </CampoContexto>
      {(ajuda || contador != null) && (
        <div className="flex items-start justify-between gap-3">
          {ajuda ? (
            <p id={`${id}-ajuda`} className="text-corpo-p text-muted-foreground">
              {ajuda}
            </p>
          ) : (
            <span />
          )}
          {contador != null && (
            <span className="num text-legenda whitespace-nowrap text-muted-foreground">
              {contador}
            </span>
          )}
        </div>
      )}
      <ErroDoCampo id={`${id}-erro`}>{erro}</ErroDoCampo>
    </div>
  )
}
