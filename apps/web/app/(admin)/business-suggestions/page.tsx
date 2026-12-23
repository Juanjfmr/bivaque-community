import type { Route } from "next"
import Link from "next/link"
import { requireOperatorId } from "../../../lib/admin/operator"
import { TAMANHO_PAGINA_SUGESTOES } from "../../../lib/providers/sugestoes-negocio"
import { createServerClient } from "../../../lib/supabase/server"
import { QueryError } from "../admissions/query-error"

export const dynamic = "force-dynamic"

export default async function BusinessSuggestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string; decisao?: string }>
}) {
  const client = createServerClient()
  const operador = await requireOperatorId(client)
  if (!operador) return null

  const { pagina, decisao } = await searchParams
  const numero = Number(pagina ?? 1)
  const paginaAtual = Number.isSafeInteger(numero) && numero > 0 && numero <= 100_000 ? numero : 1
  const { data, error } = await client.rpc("operator_list_provider_suggestions", {
    p_operator_id: operador,
    p_offset: (paginaAtual - 1) * TAMANHO_PAGINA_SUGESTOES,
  })
  const relogio = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Manaus" })

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-2xl font-semibold">Sugestões de negócios</h1>
      {decisao === "registrada" && <p role="status">Decisão registrada.</p>}
      {error ? (
        <QueryError message="Não foi possível carregar as sugestões agora." />
      ) : (
        <>
          {!data?.length && <p>Nenhuma sugestão nesta página.</p>}
          <ol className="grid gap-4">
            {data?.slice(0, TAMANHO_PAGINA_SUGESTOES).map((sugestao) => (
              <li key={sugestao.id} className="rounded-xl border border-border bg-surface p-4">
                <Link
                  href={("/business-suggestions/" + sugestao.id) as Route}
                  className="inline-flex min-h-11 items-center break-words font-semibold underline"
                >
                  {sugestao.display_name}
                </Link>
                <p className="text-sm text-muted">
                  {sugestao.neighborhood}, {sugestao.city_name} · {sugestao.state_code} ·{" "}
                  <time dateTime={sugestao.created_at}>
                    {relogio.format(new Date(sugestao.created_at))}
                  </time>
                </p>
              </li>
            ))}
          </ol>
          <nav aria-label="Páginas das sugestões" className="flex gap-4">
            {paginaAtual > 1 && (
              <Link
                href={("/business-suggestions?pagina=" + (paginaAtual - 1)) as Route}
                className="min-h-11 underline"
              >
                Anterior
              </Link>
            )}
            {(data?.length ?? 0) > TAMANHO_PAGINA_SUGESTOES && paginaAtual < 100_000 && (
              <Link
                href={("/business-suggestions?pagina=" + (paginaAtual + 1)) as Route}
                className="min-h-11 underline"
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
