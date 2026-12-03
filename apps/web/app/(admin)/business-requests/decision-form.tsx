"use client"

import { useActionState } from "react"

const labels = {
  remove: "Confirmar remoção da ficha",
  verify: "Encaminhar para verificação",
  close: "Encerrar atendimento",
} as const

export function BusinessRequestDecision({
  action,
  decision,
}: {
  action: (previous: string, form: FormData) => Promise<string>
  decision: keyof typeof labels
}) {
  const [message, submit, pending] = useActionState(action, "")
  return (
    <form action={submit} className="flex flex-col items-start gap-2">
      <input type="hidden" name="decision" value={decision} />
      {decision !== "verify" && (
        <label className="inline-flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="confirmation" value="confirmed" required />
          {decision === "remove"
            ? "Confirmo que esta ficha comunitária deve ser removida."
            : "Confirmo que o atendimento foi concluído pelo canal responsável."}
        </label>
      )}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-md border border-border px-3 text-sm font-medium disabled:opacity-60"
      >
        {pending ? "Registrando…" : labels[decision]}
      </button>
      <p role="status" className="text-sm">
        {message}
      </p>
    </form>
  )
}
