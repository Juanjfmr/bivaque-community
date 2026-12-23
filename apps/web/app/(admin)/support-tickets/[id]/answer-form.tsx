"use client"

import { useActionState } from "react"

const CAMPO = "min-h-32 rounded-md border border-border bg-background px-3 py-2 text-foreground"
const BOTAO =
  "min-h-11 rounded-md border border-border px-3 text-sm font-medium disabled:opacity-60"

export function RespostaDoChamado({
  action,
  ehTelefone,
}: {
  action: (previous: string, form: FormData) => Promise<string>
  ehTelefone: boolean
}) {
  const [mensagem, enviar, pendente] = useActionState(action, "")
  return (
    <form
      action={enviar}
      className="grid max-w-xl gap-4 rounded-xl border border-border bg-surface p-4"
    >
      <label className="grid gap-2 text-sm">
        Resposta
        <textarea
          name="resposta"
          required
          minLength={1}
          maxLength={4000}
          rows={5}
          className={CAMPO}
        />
      </label>
      <label className="inline-flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="confirmar" value="sim" required />
        {ehTelefone
          ? "Confirmo que enviei a resposta ao telefone e quero registrá-la."
          : "Confirmo que esta é a resposta que será enviada."}
      </label>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pendente} className={BOTAO}>
          {pendente ? "Registrando…" : "Responder"}
        </button>
      </div>
      <p role="status" className="text-sm">
        {pendente ? "Registrando…" : mensagem}
      </p>
    </form>
  )
}
