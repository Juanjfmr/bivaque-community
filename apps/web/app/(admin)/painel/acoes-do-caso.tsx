"use client"

import { PROVIDER_CATEGORIES, PROVIDER_CATEGORY_LABELS } from "@bivaque/domain"
import {
  type FormEvent,
  type ReactNode,
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
} from "react"
import { FeedbackAlert } from "../../components/bivaque/feedback-alert"
import type { Acoes } from "./caso"
import { BOTAO, BOTAO_PERIGO, BOTAO_PRINCIPAL, CAMPO, CARTAO } from "./estilos"
import type { Resultado } from "./resolver"

type Enviar = (form: FormData) => void

function Botao({
  acao,
  pendente,
  estilo = BOTAO,
  children,
}: {
  acao: string
  pendente: boolean
  estilo?: string
  children: ReactNode
}) {
  return (
    <button type="submit" name="acao" value={acao} disabled={pendente} className={estilo}>
      {pendente ? "Registrando…" : children}
    </button>
  )
}

function Texto({
  nome,
  rotulo,
  obrigatorio = true,
  maximo = 1000,
  valor,
}: {
  nome: string
  rotulo: string
  obrigatorio?: boolean
  maximo?: number
  valor?: string
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {rotulo}
      </label>
      <textarea
        id={id}
        name={nome}
        required={obrigatorio}
        maxLength={maximo}
        rows={valor ? 6 : 3}
        defaultValue={valor}
        className={CAMPO}
      />
    </div>
  )
}

function Confirmar({ children }: { children: ReactNode }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input type="checkbox" name="confirmar" value="sim" required className="size-5 shrink-0" />
      {children}
    </label>
  )
}

/** Ação secundária ou destrutiva fica fechada até a pessoa pedir. */
function Recolhido({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className="rounded-lg border border-border px-3">
      <summary className="min-h-11 cursor-pointer text-sm font-medium leading-11">{titulo}</summary>
      <div className="pb-3">{children}</div>
    </details>
  )
}

/**
 * O React 19 limpa o formulário depois de `action`, inclusive quando a ação devolve erro. Enviar
 * pelo `onSubmit` mantém o que foi digitado; `action` fica para o envio sem JavaScript.
 */
export function enviarSemLimpar(enviar: Enviar) {
  return (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const form = new FormData(evento.currentTarget, (evento.nativeEvent as SubmitEvent).submitter)
    startTransition(() => enviar(form))
  }
}

/** Depois de gravar, aí sim os campos voltam ao início. */
export function useLimparAoGravar(resultado: Resultado) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (resultado.status !== "ok") return
    for (const form of ref.current?.querySelectorAll("form") ?? []) form.reset()
  }, [resultado])
  return ref
}

function Formulario({ enviar, children }: { enviar: Enviar; children: ReactNode }) {
  return (
    <form action={enviar} onSubmit={enviarSemLimpar(enviar)} className="flex flex-col gap-3">
      {children}
    </form>
  )
}

export function SuspenderCampos() {
  const id = useId()
  return (
    <>
      <Texto nome="motivo" rotulo="Motivo da suspensão" />
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          Prazo em dias
        </label>
        <input
          id={id}
          type="number"
          name="days"
          min={1}
          max={365}
          defaultValue={7}
          required
          className={CAMPO}
        />
      </div>
    </>
  )
}

function RecusaDoCadastro({
  enviar,
  pendente,
  userId,
}: {
  enviar: Enviar
  pendente: boolean
  userId: string | null
}) {
  return (
    <Recolhido titulo="Recusar o cadastro em definitivo">
      <Formulario enviar={enviar}>
        <input type="hidden" name="userId" value={userId ?? ""} />
        <Texto nome="motivo" rotulo="Motivo (a pessoa não vê este texto)" />
        <Botao acao="recusar-cadastro" pendente={pendente} estilo={BOTAO_PERIGO}>
          Recusar cadastro
        </Botao>
      </Formulario>
    </Recolhido>
  )
}

function Formularios({
  acoes,
  memberId,
  enviar,
  pendente,
}: {
  acoes: Acoes
  memberId: string | null
  enviar: Enviar
  pendente: boolean
}) {
  switch (acoes.tipo) {
    case "document":
      return (
        <>
          <Formulario enviar={enviar}>
            <fieldset className="flex flex-col">
              <legend className="text-sm font-medium">Categoria no documento</legend>
              {[
                ["active_federal_military", "Militar da ativa"],
                ["veteran", "Veterano"],
                ["military_pensioner", "Pensionista militar"],
              ].map(([valor, rotulo]) => (
                <label key={valor} className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="radio"
                    name="eligibilityClass"
                    value={valor}
                    required
                    className="size-5"
                  />
                  {rotulo}
                </label>
              ))}
            </fieldset>
            <Botao acao="aprovar" pendente={pendente} estilo={BOTAO_PRINCIPAL}>
              Aprovar documento
            </Botao>
          </Formulario>
          <Recolhido titulo="Recusar este documento">
            <Formulario enviar={enviar}>
              <Texto nome="motivo" rotulo="Motivo (a pessoa não vê este texto)" />
              <Botao acao="recusar-documento" pendente={pendente} estilo={BOTAO_PERIGO}>
                Recusar documento
              </Botao>
            </Formulario>
          </Recolhido>
          {acoes.podeRecusarCadastro && (
            <RecusaDoCadastro enviar={enviar} pendente={pendente} userId={memberId} />
          )}
        </>
      )
    case "verification":
      return <RecusaDoCadastro enviar={enviar} pendente={pendente} userId={memberId} />
    case "support":
      return (
        <Formulario enviar={enviar}>
          <Texto nome="resposta" rotulo="Resposta" maximo={4000} />
          <Confirmar>
            {acoes.telefone
              ? "Já enviei a resposta ao telefone e quero registrar."
              : "Esta é a resposta que será enviada."}
          </Confirmar>
          <Botao acao="responder" pendente={pendente} estilo={BOTAO_PRINCIPAL}>
            Responder
          </Botao>
        </Formulario>
      )
    case "report":
      return (
        <>
          <Formulario enviar={enviar}>
            <fieldset className="flex flex-col">
              <legend className="text-sm font-medium">Decisão sobre o conteúdo</legend>
              {[
                ["manter", "Manter conteúdo"],
                ["ocultar", acoes.nota ? "Ocultar nota" : "Ocultar conteúdo"],
                ["remover", acoes.nota ? "Remover indicação" : "Remover conteúdo"],
              ].map(([valor, rotulo]) => (
                <label key={valor} className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="radio" name="acao" value={valor} required className="size-5" />
                  {rotulo}
                </label>
              ))}
            </fieldset>
            <Texto nome="motivo" rotulo="Justificativa (opcional)" obrigatorio={false} />
            <button type="submit" disabled={pendente} className={BOTAO_PRINCIPAL}>
              {pendente ? "Registrando…" : "Confirmar decisão"}
            </button>
          </Formulario>
          {memberId && (
            <Recolhido titulo="Suspender o autor">
              <Formulario enviar={enviar}>
                <input type="hidden" name="userId" value={memberId} />
                <SuspenderCampos />
                <Botao acao="suspender" pendente={pendente} estilo={BOTAO_PERIGO}>
                  Suspender conta
                </Botao>
              </Formulario>
            </Recolhido>
          )}
        </>
      )
    case "business_suggestion":
      return (
        <>
          {acoes.telefone && (
            <Formulario enviar={enviar}>
              <CampoCurto nome="nome" rotulo="Nome" valor={acoes.nome} maximo={80} />
              <label className="flex flex-col gap-1 text-sm font-medium">
                Categoria
                <select name="categoria" defaultValue={acoes.categoria} className={CAMPO}>
                  {PROVIDER_CATEGORIES.map((categoria) => (
                    <option key={categoria} value={categoria}>
                      {PROVIDER_CATEGORY_LABELS[categoria]}
                    </option>
                  ))}
                </select>
              </label>
              <CampoCurto nome="bairro" rotulo="Bairro" valor={acoes.bairro} maximo={60} />
              <CampoCurto
                nome="telefone"
                rotulo="Telefone público"
                valor={acoes.telefone}
                maximo={40}
              />
              <Confirmar>Conferi os dados e confirmo a publicação.</Confirmar>
              <Botao acao="publish" pendente={pendente} estilo={BOTAO_PRINCIPAL}>
                Publicar ficha
              </Botao>
            </Formulario>
          )}
          <Recolhido titulo="Recusar a sugestão">
            <Formulario enviar={enviar}>
              <Confirmar>Confirmo a recusa.</Confirmar>
              <Botao acao="reject" pendente={pendente} estilo={BOTAO_PERIGO}>
                Recusar sugestão
              </Botao>
            </Formulario>
          </Recolhido>
        </>
      )
    case "business_request":
      return (
        <>
          {acoes.decisoes.map((decisao) => (
            <Formulario key={decisao} enviar={enviar}>
              {decisao !== "verify" && (
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    name="confirmation"
                    value="confirmed"
                    required
                    className="size-5 shrink-0"
                  />
                  {decisao === "remove"
                    ? "Confirmo que esta ficha comunitária deve ser removida."
                    : "Confirmo que o atendimento foi concluído pelo canal responsável."}
                </label>
              )}
              <Botao
                acao={decisao}
                pendente={pendente}
                estilo={decisao === "remove" ? BOTAO_PERIGO : BOTAO_PRINCIPAL}
              >
                {decisao === "remove"
                  ? "Remover ficha"
                  : decisao === "verify"
                    ? "Encaminhar para verificação"
                    : "Encerrar atendimento"}
              </Botao>
            </Formulario>
          ))}
        </>
      )
    case "guide_entry":
      return (
        <>
          <Formulario enviar={enviar}>
            <Botao acao="approve" pendente={pendente} estilo={BOTAO_PRINCIPAL}>
              Aprovar e publicar
            </Botao>
          </Formulario>
          <Recolhido titulo="Recusar">
            <Formulario enviar={enviar}>
              <Texto nome="motivo" rotulo="Motivo (opcional)" obrigatorio={false} maximo={500} />
              <Botao acao="reject" pendente={pendente} estilo={BOTAO_PERIGO}>
                Recusar sugestão
              </Botao>
            </Formulario>
          </Recolhido>
        </>
      )
    case "guide_correction":
      return (
        <>
          <Formulario enviar={enviar}>
            <input type="hidden" name="entryId" value={acoes.entryId} />
            {acoes.secao ? (
              <>
                <CampoCurto
                  nome="sectionTitle"
                  rotulo="Título da seção"
                  valor={acoes.secao.titulo}
                  maximo={200}
                />
                <Texto
                  nome="sectionBody"
                  rotulo="Texto publicado"
                  maximo={20000}
                  valor={acoes.secao.corpo}
                />
              </>
            ) : (
              <Texto nome="summary" rotulo="Resumo publicado" maximo={5000} valor={acoes.resumo} />
            )}
            <Texto nome="note" rotulo="Nota da decisão (opcional)" obrigatorio={false} />
            <Botao acao="apply" pendente={pendente} estilo={BOTAO_PRINCIPAL}>
              Publicar correção
            </Botao>
          </Formulario>
          <Recolhido titulo="Recusar a correção">
            <Formulario enviar={enviar}>
              <input type="hidden" name="entryId" value={acoes.entryId} />
              <Texto nome="note" rotulo="Justificativa (quem sugeriu vê)" />
              <Botao acao="reject" pendente={pendente} estilo={BOTAO_PERIGO}>
                Recusar correção
              </Botao>
            </Formulario>
          </Recolhido>
        </>
      )
    default:
      return null
  }
}

function CampoCurto({
  nome,
  rotulo,
  valor,
  maximo,
}: {
  nome: string
  rotulo: string
  valor: string
  maximo: number
}) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {rotulo}
      <input name={nome} defaultValue={valor} required maxLength={maximo} className={CAMPO} />
    </label>
  )
}

// Fica sempre montado, mesmo com o caso encerrado: é o que mantém na tela o aviso do que acabou
// de ser gravado quando o servidor redesenha o caso já fora da fila.
export function AcoesDoCaso({
  action,
  acoes,
  aberto,
  memberId,
}: {
  action: (anterior: Resultado, form: FormData) => Promise<Resultado>
  acoes: Acoes
  aberto: boolean
  memberId: string | null
}) {
  const [resultado, enviar, pendente] = useActionState(action, { status: "parado", mensagem: "" })
  const ref = useLimparAoGravar(resultado)
  return (
    <section ref={ref} aria-label="Ações" className="flex flex-col gap-3">
      {resultado.status !== "parado" && (
        <FeedbackAlert
          variant={resultado.status === "ok" ? "success" : "warning"}
          title={resultado.status === "ok" ? "Feito" : "Não foi registrado"}
          description={resultado.mensagem}
        />
      )}
      {resultado.descartePendente && (
        <Formulario enviar={enviar}>
          <Botao acao="descartar" pendente={pendente}>
            Tentar descartar o arquivo
          </Botao>
        </Formulario>
      )}
      {aberto ? (
        <div className={`${CARTAO} flex flex-col gap-4`}>
          <Formularios acoes={acoes} memberId={memberId} enviar={enviar} pendente={pendente} />
        </div>
      ) : (
        <p className="text-sm font-medium">Caso resolvido. Não há mais nada a decidir aqui.</p>
      )}
    </section>
  )
}
