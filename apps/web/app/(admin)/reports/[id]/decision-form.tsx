"use client"

import { Button, Radio, RadioGroup, TextArea } from "@heroui/react"
import { useActionState, useId, useState } from "react"
import { FeedbackAlert } from "../../../components/bivaque/feedback-alert"

// Estado serializável devolvido pela Server Action de decisão. A recusa por
// falta de operador e o conflito de encerramento são estados VISÍVEIS — a
// action não pode falar em silêncio (contrato RECON-011).
export interface DecisionState {
  status: "idle" | "ok" | "forbidden" | "error"
  message: string
}

export type DecisionAction = (prev: DecisionState, formData: FormData) => Promise<DecisionState>

const IDLE_STATE: DecisionState = { status: "idle", message: "" }

// O veredito é sempre humano: nada aqui chega pré-selecionado. Sem
// defaultValue, sem heurística, sem "sugestão" — a marcação e a justificativa
// representam uma decisão que uma pessoa já tomou. O botão libera quando a
// decisão está marcada; a justificativa é opcional e validada no servidor.
// O alvo da decisão vem do fechamento da página,
// nunca deste formulário.
export function DecisionForm({
  action,
  notaDeIndicacao,
}: {
  action: DecisionAction
  notaDeIndicacao: boolean
}) {
  const [state, formAction, isPending] = useActionState(action, IDLE_STATE)
  const [decision, setDecision] = useState<string | null>(null)
  const justificativaId = useId()
  const canConfirm = decision !== null

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <RadioGroup
        name="decision"
        aria-label="Decisão sobre o conteúdo"
        value={decision ?? ""}
        onChange={(value) => setDecision(value)}
        isDisabled={isPending}
        orientation="vertical"
      >
        <Radio value="manter">
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            <div className="flex flex-col gap-0.5">
              <span>Manter conteúdo</span>
              <span className="text-xs text-muted">
                O conteúdo permanece visível para a comunidade.
              </span>
            </div>
          </Radio.Content>
        </Radio>
        <Radio value="ocultar">
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            <div className="flex flex-col gap-0.5">
              <span>{notaDeIndicacao ? "Ocultar nota" : "Ocultar conteúdo"}</span>
              <span className="text-xs text-muted">
                {notaDeIndicacao
                  ? "A nota sai da ficha e a indicação continua contando."
                  : "O conteúdo será ocultado da comunidade."}
              </span>
            </div>
          </Radio.Content>
        </Radio>
        <Radio value="remover">
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            <div className="flex flex-col gap-0.5">
              <span>{notaDeIndicacao ? "Remover indicação" : "Remover conteúdo"}</span>
              <span className="text-xs text-muted">
                {notaDeIndicacao
                  ? "A indicação e a nota saem da ficha."
                  : "Remove da comunidade, preservando o registro da decisão."}
              </span>
            </div>
          </Radio.Content>
        </Radio>
      </RadioGroup>

      <div className="flex flex-col gap-1">
        <label htmlFor={justificativaId} className="text-sm font-medium">
          Justificativa da decisão (opcional)
        </label>
        <TextArea
          id={justificativaId}
          name="justificativa"
          maxLength={1000}
          aria-describedby={`${justificativaId}-help`}
          disabled={isPending}
          className="w-full"
        />
        <p id={`${justificativaId}-help`} role="note" className="text-xs text-muted">
          Descreva a decisão tomada e o fundamento dela. O texto fica registrado na denúncia.
        </p>
      </div>

      {state.status === "ok" && (
        <FeedbackAlert variant="success" title="Decisão registrada" description={state.message} />
      )}
      {state.status === "forbidden" && (
        <FeedbackAlert
          variant="danger"
          title="Ação recusada"
          description="Sua conta não tem permissão de operação sobre esta denúncia. Nada foi alterado."
        />
      )}
      {state.status === "error" && (
        <FeedbackAlert
          variant="warning"
          title="Não foi possível registrar"
          description={state.message}
        />
      )}

      <div>
        <Button
          type="submit"
          variant="primary"
          className="min-h-11"
          isDisabled={!canConfirm || isPending}
        >
          {isPending ? "Registrando decisão…" : "Confirmar decisão"}
        </Button>
      </div>
    </form>
  )
}
