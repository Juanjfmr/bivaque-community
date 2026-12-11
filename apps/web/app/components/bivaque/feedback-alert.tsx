"use client"

import type { ReactNode } from "react"

type FeedbackVariant = "info" | "success" | "warning" | "danger"

interface FeedbackAlertProps {
  variant: FeedbackVariant
  title?: string
  description?: ReactNode
  actions?: ReactNode
  onClose?: () => void
  className?: string
}

// Superfície de aviso em HTML semântico, sem biblioteca de interface.
// Centraliza toda mensagem de sucesso/erro/aviso/informação num só arquivo.
// `danger`/`warning` usam role="alert" (assertivo); `success`/`info` usam
// role="status" (polido) — nunca misturar, por causa dos leitores de tela.
const VARIANT_TO_ROLE: Record<FeedbackVariant, "alert" | "status"> = {
  danger: "alert",
  warning: "alert",
  success: "status",
  info: "status",
}

const VARIANT_TO_BORDER: Record<FeedbackVariant, string> = {
  danger: "border-[var(--danger)]",
  warning: "border-[var(--warning)]",
  success: "border-[var(--success)]",
  info: "border-border",
}

export function FeedbackAlert({
  variant,
  title,
  description,
  actions,
  onClose,
  className,
}: FeedbackAlertProps) {
  const role = VARIANT_TO_ROLE[variant]
  const resolvedClassName = className ?? ""
  return (
    <div
      role={role}
      data-variant={variant}
      className={`flex w-full items-start gap-3 rounded-lg border bg-[var(--semantic-surface)] p-3 ${VARIANT_TO_BORDER[variant]} ${resolvedClassName}`}
    >
      <div className="flex flex-1 flex-col gap-1">
        {title ? <p className="text-sm font-semibold">{title}</p> : null}
        {description ? <div className="text-sm">{description}</div> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar aviso"
          className="inline-flex min-h-11 min-w-11 items-center justify-center"
        >
          <span aria-hidden="true">×</span>
        </button>
      ) : null}
    </div>
  )
}

export default FeedbackAlert
