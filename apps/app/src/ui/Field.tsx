import { type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes, useId } from "react"
import { Icon } from "./Icon"

type Comum = {
  rotulo: string
  descricao?: string | undefined
  erro?: string | undefined
  obrigatorio?: boolean | undefined
  layout?: string | undefined
}

function Moldura({
  id,
  rotulo,
  descricao,
  erro,
  obrigatorio,
  layout,
  children,
}: Comum & { id: string; children: ReactNode }) {
  return (
    <div
      className={["bv-field", layout].filter(Boolean).join(" ")}
      data-erro={erro ? true : undefined}
    >
      <label className="bv-label" htmlFor={id}>
        {rotulo}
        {obrigatorio ? <span aria-hidden="true"> *</span> : null}
      </label>
      {descricao ? (
        <p className="bv-caption bv-field__descricao" id={`${id}-descricao`}>
          {descricao}
        </p>
      ) : null}
      {children}
      {erro ? (
        <p className="bv-caption bv-field__erro" id={`${id}-erro`}>
          <Icon nome="erro" tamanho={16} />
          {erro}
        </p>
      ) : null}
    </div>
  )
}

function descritoPor(id: string, descricao?: string, erro?: string): string | undefined {
  const ids = [descricao ? `${id}-descricao` : "", erro ? `${id}-erro` : ""].filter(Boolean)
  return ids.length > 0 ? ids.join(" ") : undefined
}

export type InputProps = Comum &
  Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "style" | "id">

/** Campo de uma linha com rótulo, ajuda e erro ligados por ARIA. Texto em 16 px (sem zoom no iOS). */
export function Input({ rotulo, descricao, erro, obrigatorio, layout, ...resto }: InputProps) {
  const id = useId()
  return (
    <Moldura
      id={id}
      rotulo={rotulo}
      descricao={descricao}
      erro={erro}
      obrigatorio={obrigatorio}
      layout={layout}
    >
      <input
        {...resto}
        id={id}
        className="bv-input bv-body"
        required={obrigatorio}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descritoPor(id, descricao, erro)}
      />
    </Moldura>
  )
}

export type TextareaProps = Comum &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className" | "style" | "id">

export function Textarea({
  rotulo,
  descricao,
  erro,
  obrigatorio,
  layout,
  rows = 4,
  ...resto
}: TextareaProps) {
  const id = useId()
  return (
    <Moldura
      id={id}
      rotulo={rotulo}
      descricao={descricao}
      erro={erro}
      obrigatorio={obrigatorio}
      layout={layout}
    >
      <textarea
        {...resto}
        id={id}
        rows={rows}
        className="bv-input bv-textarea bv-body"
        required={obrigatorio}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descritoPor(id, descricao, erro)}
      />
    </Moldura>
  )
}
