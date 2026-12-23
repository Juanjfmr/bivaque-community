"use client"

import { PROVIDER_CATEGORIES, PROVIDER_CATEGORY_LABELS } from "@bivaque/domain"
import { useActionState } from "react"

const CAMPO = "min-h-11 rounded-md border border-border bg-background px-3 text-foreground"
const BOTAO =
  "min-h-11 rounded-md border border-border px-3 text-sm font-medium disabled:opacity-60"

export function DecisaoDaSugestao({
  action,
  sugestao,
}: {
  action: (previous: string, form: FormData) => Promise<string>
  sugestao: { nome: string; categoria: string; bairro: string; telefone: string | null }
}) {
  const [mensagem, enviar, pendente] = useActionState(action, "")
  return (
    <form
      action={enviar}
      className="grid max-w-xl gap-4 rounded-xl border border-border bg-surface p-4"
    >
      {sugestao.telefone ? (
        <>
          <label className="grid gap-2 text-sm">
            Nome
            <input
              name="nome"
              defaultValue={sugestao.nome}
              required
              minLength={2}
              maxLength={80}
              className={CAMPO}
            />
          </label>
          <label className="grid gap-2 text-sm">
            Categoria
            <select name="categoria" defaultValue={sugestao.categoria} required className={CAMPO}>
              {PROVIDER_CATEGORIES.map((categoria) => (
                <option key={categoria} value={categoria}>
                  {PROVIDER_CATEGORY_LABELS[categoria]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm">
            Bairro
            <input
              name="bairro"
              defaultValue={sugestao.bairro}
              required
              minLength={2}
              maxLength={60}
              className={CAMPO}
            />
          </label>
          <label className="grid gap-2 text-sm">
            Telefone público
            <input
              name="telefone"
              type="tel"
              defaultValue={sugestao.telefone}
              required
              maxLength={40}
              className={CAMPO}
            />
          </label>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">A publicação está indisponível para esta sugestão.</p>
          <p className="text-sm">
            {sugestao.bairro} ·{" "}
            {PROVIDER_CATEGORY_LABELS[sugestao.categoria as keyof typeof PROVIDER_CATEGORY_LABELS]}
          </p>
        </>
      )}
      <label className="inline-flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="confirmar" value="sim" required />
        Confirmo a decisão sobre esta sugestão.
      </label>
      <div className="flex flex-wrap gap-3">
        {sugestao.telefone && (
          <button
            type="submit"
            name="decisao"
            value="publish"
            disabled={pendente}
            className={BOTAO}
          >
            Publicar ficha
          </button>
        )}
        <button type="submit" name="decisao" value="reject" disabled={pendente} className={BOTAO}>
          Recusar sugestão
        </button>
      </div>
      <p role="status" className="text-sm">
        {pendente ? "Registrando…" : mensagem}
      </p>
    </form>
  )
}
