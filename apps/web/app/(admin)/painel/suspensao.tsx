"use client"

import { useActionState } from "react"
import { FeedbackAlert } from "../../components/bivaque/feedback-alert"
import { enviarSemLimpar, SuspenderCampos, useLimparAoGravar } from "./acoes-do-caso"
import { BOTAO_PERIGO, BOTAO_PRINCIPAL, CAMPO, CARTAO } from "./estilos"
import type { Resultado } from "./resolver"

export function Suspensao({
  action,
  suspensa,
}: {
  action: (anterior: Resultado, form: FormData) => Promise<Resultado>
  suspensa: boolean
}) {
  const [resultado, enviar, pendente] = useActionState(action, { status: "parado", mensagem: "" })
  const formulario = (
    <form action={enviar} onSubmit={enviarSemLimpar(enviar)} className="flex flex-col gap-3">
      {suspensa ? (
        <label className="flex flex-col gap-1 text-sm font-medium">
          Motivo para reativar
          <textarea name="motivo" required maxLength={1000} rows={3} className={CAMPO} />
        </label>
      ) : (
        <SuspenderCampos />
      )}
      <button
        type="submit"
        name="acao"
        value={suspensa ? "reativar" : "suspender"}
        disabled={pendente}
        className={suspensa ? BOTAO_PRINCIPAL : BOTAO_PERIGO}
      >
        {pendente ? "Registrando…" : suspensa ? "Reativar conta" : "Suspender conta"}
      </button>
    </form>
  )
  const ref = useLimparAoGravar(resultado)
  return (
    <section ref={ref} aria-label="Suspensão" className="flex flex-col gap-3">
      {resultado.status !== "parado" && (
        <FeedbackAlert
          variant={resultado.status === "ok" ? "success" : "warning"}
          title={resultado.status === "ok" ? "Feito" : "Não foi registrado"}
          description={resultado.mensagem}
        />
      )}
      {suspensa ? (
        <div className={CARTAO}>{formulario}</div>
      ) : (
        <details className={CARTAO}>
          <summary className="min-h-11 cursor-pointer text-sm font-medium leading-11">
            Suspender esta conta
          </summary>
          <p className="mb-3 text-sm text-muted">
            Suspender bloqueia novas ações. A leitura e a Ajuda continuam disponíveis.
          </p>
          {formulario}
        </details>
      )}
    </section>
  )
}
