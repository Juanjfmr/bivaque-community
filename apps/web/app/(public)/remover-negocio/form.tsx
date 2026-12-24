"use client"

import { useActionState } from "react"
import { pedirRemocao } from "./actions"

export type EstadoDoPedido = Readonly<{ enviado: boolean; mensagem: string }>

const INICIAL: EstadoDoPedido = { enviado: false, mensagem: "" }

export function FormularioDeRemocao() {
  const [estado, enviar, enviando] = useActionState(pedirRemocao, INICIAL)

  if (estado.enviado) {
    return (
      <p role="status" className="en-lead">
        Pedido recebido. Antes de tirar qualquer coisa, a equipe confirma o pedido pelo telefone
        informado.
      </p>
    )
  }

  return (
    <form action={enviar} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        Nome do negócio
        <input
          name="negocio"
          required
          minLength={2}
          maxLength={120}
          autoComplete="organization"
          className="min-h-11 rounded-md border border-border bg-surface px-3"
        />
      </label>
      <label className="flex flex-col gap-1">
        Telefone do negócio, com DDD
        <input
          name="telefone"
          type="tel"
          required
          maxLength={25}
          autoComplete="tel"
          className="min-h-11 rounded-md border border-border bg-surface px-3"
        />
      </label>
      <label className="flex flex-col gap-1">
        Observação (opcional)
        <textarea
          name="mensagem"
          maxLength={500}
          rows={3}
          className="rounded-md border border-border bg-surface px-3 py-2"
        />
      </label>
      <div aria-hidden="true" hidden>
        <input name="site" tabIndex={-1} autoComplete="off" />
      </div>
      <button
        type="submit"
        disabled={enviando}
        className="min-h-11 rounded-md border border-border px-4 font-medium disabled:opacity-60"
      >
        {enviando ? "Enviando…" : "Pedir remoção"}
      </button>
      <p role="alert">{estado.mensagem}</p>
    </form>
  )
}
