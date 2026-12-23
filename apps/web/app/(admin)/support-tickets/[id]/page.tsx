import type { Route } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { requireOperatorId, UUID_RE } from "../../../../lib/admin/operator"
import { createServerClient } from "../../../../lib/supabase/server"
import { rotuloDoAssuntoDeAjuda } from "../../../../lib/support/topicos"
import { QueryError } from "../../admissions/query-error"
import { responderChamado } from "./actions"
import { RespostaDoChamado } from "./answer-form"

export const dynamic = "force-dynamic"

type Chamado = Readonly<{
  id: string
  topic: string
  body: string | null
  status: "open" | "answered"
  created_at: string
  answered_at: string | null
  reply: string | null
  contact: string | null
  has_account: boolean
}>

const relogio = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
})

function dataValida(iso: string): string {
  const data = new Date(iso)
  return Number.isNaN(data.getTime()) ? iso : relogio.format(data)
}

export default async function SupportTicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ resposta?: string }>
}) {
  const client = createServerClient()
  const operador = await requireOperatorId(client)
  if (!operador) return null
  const { id } = await params
  if (!UUID_RE.test(id)) notFound()

  const { data, error } = await client.rpc("operator_read_support_ticket", {
    p_operator_id: operador,
    p_ticket_id: id,
  })
  if (error) return <QueryError message="Não foi possível carregar o pedido de ajuda agora." />
  const chamado = (data as readonly Chamado[] | null)?.[0]
  if (!chamado) notFound()
  const { resposta } = await searchParams

  const ehTelefone =
    !chamado.has_account && chamado.contact !== null && !chamado.contact.includes("@")
  const dadosApagados = chamado.body === null

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <Link
        href={"/support-tickets" as Route}
        className="inline-flex min-h-11 items-center underline"
      >
        Voltar à fila
      </Link>
      {resposta === "registrada" && <p role="status">Resposta registrada.</p>}
      <div>
        <h1 className="break-words text-2xl font-semibold">
          {rotuloDoAssuntoDeAjuda(chamado.topic)}
        </h1>
        <p className="text-sm text-muted">
          {chamado.status === "answered" ? "Respondido" : "Aberto"} ·{" "}
          <time dateTime={chamado.created_at}>{dataValida(chamado.created_at)}</time>
        </p>
      </div>

      <section aria-labelledby="chamado-texto" className="grid gap-2">
        <h2 id="chamado-texto" className="font-semibold">
          Pedido
        </h2>
        {chamado.body === null ? (
          <p className="text-sm text-muted">Dados apagados pelo prazo de guarda</p>
        ) : (
          <p className="break-words whitespace-pre-wrap rounded-xl border border-border bg-surface p-4">
            {chamado.body}
          </p>
        )}
      </section>

      <section aria-labelledby="chamado-contato" className="grid gap-2">
        <h2 id="chamado-contato" className="font-semibold">
          Contato
        </h2>
        {chamado.has_account ? (
          <p className="text-sm text-muted">
            Pessoa com conta: a resposta aparece nos avisos do app e sai por e-mail quando a conta
            tem endereço.
          </p>
        ) : chamado.contact === null ? (
          <p className="text-sm text-muted">Dados apagados pelo prazo de guarda</p>
        ) : (
          <>
            <p className="break-words">
              {ehTelefone ? "Telefone" : "E-mail"}: {chamado.contact}
            </p>
            {ehTelefone && (
              <p className="rounded-xl border border-border bg-surface p-4 text-sm">
                A resposta não sai sozinha para telefone. Envie a mensagem por fora antes de
                registrar a resposta aqui.
              </p>
            )}
          </>
        )}
      </section>

      {chamado.status === "answered" ? (
        <section aria-labelledby="chamado-resposta" className="grid gap-2">
          <h2 id="chamado-resposta" className="font-semibold">
            Resposta
          </h2>
          <p className="text-sm text-muted">
            Enviada em{" "}
            {chamado.answered_at === null ? "data indisponível" : dataValida(chamado.answered_at)}
          </p>
          <p className="break-words whitespace-pre-wrap rounded-xl border border-border bg-surface p-4">
            {chamado.reply ?? ""}
          </p>
        </section>
      ) : dadosApagados ? (
        <section aria-labelledby="chamado-apagado" className="grid gap-2">
          <h2 id="chamado-apagado" className="font-semibold">
            Dados apagados pelo prazo de guarda
          </h2>
          <p className="text-sm text-muted">Este chamado não pode mais ser respondido.</p>
        </section>
      ) : (
        <section aria-labelledby="chamado-responder" className="grid gap-2">
          <h2 id="chamado-responder" className="font-semibold">
            Responder
          </h2>
          <RespostaDoChamado action={responderChamado.bind(null, id)} ehTelefone={ehTelefone} />
        </section>
      )}
    </section>
  )
}
