import type { Route } from "next"
import Link from "next/link"
import { requireOperatorId } from "../../../lib/admin/operator"
import { createServerClient } from "../../../lib/supabase/server"
import {
  codificarCursor,
  hrefDoPainel,
  lerCursor,
  TAMANHO_PAGINA_PAINEL,
} from "../../../lib/support/painel"
import { rotuloDoAssuntoDeAjuda } from "../../../lib/support/topicos"
import { QueryError } from "../admissions/query-error"

export const dynamic = "force-dynamic"

type LinhaDaFila = Readonly<{
  id: string
  topic: string
  body_start: string
  status: "open" | "answered"
  created_at: string
  contact: string | null
  has_account: boolean
}>

const relogio = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
})

export default async function SupportTicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ depois?: string; resposta?: string }>
}) {
  const client = createServerClient()
  const operador = await requireOperatorId(client)
  if (!operador) return null

  const { depois, resposta } = await searchParams
  const cursor = lerCursor(depois)
  const { data, error } = await client.rpc("operator_list_support_tickets", {
    p_operator_id: operador,
    p_limit: TAMANHO_PAGINA_PAINEL,
    ...(cursor === null
      ? {}
      : {
          p_after_status: cursor.status,
          p_after_created_at: cursor.createdAt,
          p_after_id: cursor.id,
        }),
  })
  const linhas = (data ?? []) as readonly LinhaDaFila[]
  const temMais = linhas.length > TAMANHO_PAGINA_PAINEL
  const pagina = linhas.slice(0, TAMANHO_PAGINA_PAINEL)
  const ultima = pagina.at(-1)
  const proximo = temMais && ultima !== undefined ? codificarCursor(ultima) : null

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-2xl font-semibold">Pedidos de ajuda</h1>
      {resposta === "registrada" && <p role="status">Resposta registrada.</p>}
      {error ? (
        <QueryError message="Não foi possível carregar os pedidos de ajuda agora." />
      ) : (
        <>
          {pagina.length === 0 && <p>Nenhum pedido de ajuda nesta página.</p>}
          <ol className="grid gap-4">
            {pagina.map((pedido) => (
              <li key={pedido.id} className="rounded-xl border border-border bg-surface p-4">
                <Link
                  href={`/support-tickets/${pedido.id}` as Route}
                  className="inline-flex min-h-11 items-center break-words font-semibold underline"
                >
                  {rotuloDoAssuntoDeAjuda(pedido.topic)}
                </Link>
                <p className="break-words text-sm">
                  {pedido.body_start === ""
                    ? "Dados apagados pelo prazo de guarda"
                    : pedido.body_start}
                </p>
                <p className="text-sm text-muted">
                  {pedido.status === "answered" ? "Respondido" : "Aberto"} ·{" "}
                  <time dateTime={pedido.created_at}>
                    {relogio.format(new Date(pedido.created_at))}
                  </time>
                  {pedido.has_account ? " · Com conta" : " · Sem conta"}
                </p>
              </li>
            ))}
          </ol>
          <nav aria-label="Páginas dos pedidos de ajuda" className="flex flex-wrap gap-4">
            {depois !== undefined && (
              <Link
                href={"/support-tickets" as Route}
                className="inline-flex min-h-11 items-center underline"
              >
                Primeira página
              </Link>
            )}
            {proximo !== null && (
              <Link
                href={hrefDoPainel(proximo) as Route}
                className="inline-flex min-h-11 items-center underline"
              >
                Próxima
              </Link>
            )}
          </nav>
        </>
      )}
    </section>
  )
}
