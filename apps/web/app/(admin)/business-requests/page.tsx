import type { Route } from "next"
import Link from "next/link"
import { requireOperatorId } from "../../../lib/admin/operator"
import { createServerClient } from "../../../lib/supabase/server"
import { QueryError } from "../admissions/query-error"
import { decideBusinessRequest } from "./actions"
import { BusinessRequestDecision } from "./decision-form"

export const dynamic = "force-dynamic"

const PAGE_SIZE = 25
const STATUS = {
  open: "Abertos",
  verifying: "Em verificação",
  resolved: "Encerrados",
} as const

function queueHref(status: keyof typeof STATUS, page = 1) {
  return `/business-requests?estado=${status}&pagina=${page}` as Route
}

export default async function BusinessRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string; pagina?: string; decisao?: string }>
}) {
  const client = createServerClient()
  if (!(await requireOperatorId(client))) return null

  const { estado, pagina, decisao } = await searchParams
  const status = estado === "verifying" || estado === "resolved" ? estado : "open"
  const index = Number(pagina ?? 1)
  const page = Number.isSafeInteger(index) && index > 0 && index <= 100_000 ? index : 1
  const start = (page - 1) * PAGE_SIZE
  const { data, error } = await client
    .from("provider_claim_or_removal_requests")
    .select(
      "id, action, provider_id, business_name, business_phone, requester_contact, note, created_at, provider_profiles(display_name, listing_source, owner_user_id, is_deleted)",
    )
    .eq("status", status)
    .order("created_at")
    .order("id")
    .range(start, start + PAGE_SIZE)

  // Pedido sem conta não tem ficha: mostra o que a remoção vai alcançar.
  const phones = (data ?? []).flatMap((row) => (row.business_phone ? [row.business_phone] : []))
  const listed = phones.length
    ? await client
        .from("provider_profiles")
        .select("display_name, contact_phone, secondary_phone, owner_user_id")
        .eq("is_deleted", false)
        .or(`contact_phone.in.(${phones.join(",")}),secondary_phone.in.(${phones.join(",")})`)
    : null

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-2xl font-semibold">Pedidos sobre negócios</h1>
      {decisao === "registrada" && <p role="status">Decisão registrada.</p>}
      <nav aria-label="Estado dos pedidos" className="flex flex-wrap gap-3">
        <Link
          href={queueHref("open")}
          aria-current={status === "open" ? "page" : undefined}
          className="inline-flex min-h-11 items-center underline"
        >
          Abertos
        </Link>
        <Link
          href={queueHref("verifying")}
          aria-current={status === "verifying" ? "page" : undefined}
          className="inline-flex min-h-11 items-center underline"
        >
          Em verificação
        </Link>
        <Link
          href={queueHref("resolved")}
          aria-current={status === "resolved" ? "page" : undefined}
          className="inline-flex min-h-11 items-center underline"
        >
          Encerrados
        </Link>
      </nav>
      {error ? (
        <QueryError message="Não foi possível carregar os pedidos agora." />
      ) : (
        <>
          {!data?.length && <p>Nenhum pedido nesta página.</p>}
          <ol className="grid gap-4">
            {data?.slice(0, PAGE_SIZE).map((request) => {
              const profile = request.provider_profiles
              const canRemove =
                request.action === "remove" &&
                profile?.owner_user_id === null &&
                !profile.is_deleted &&
                (profile.listing_source === "seed_whatsapp" ||
                  profile.listing_source === "seed_directory" ||
                  profile.listing_source === "member_suggestion")
              return (
                <li
                  key={request.id}
                  className="grid min-w-0 gap-3 rounded-xl border border-border bg-surface p-4"
                >
                  <div>
                    <h2 className="break-words font-semibold">
                      {profile?.display_name ?? request.business_name ?? "Negócio indisponível"}
                    </h2>
                    <p className="text-sm text-muted">
                      {request.action === "claim" ? "Reivindicação" : "Remoção"} ·{" "}
                      <time dateTime={request.created_at}>
                        {new Date(request.created_at).toLocaleDateString("pt-BR", {
                          timeZone: "America/Manaus",
                        })}
                      </time>
                    </p>
                  </div>
                  {request.provider_id === null && status !== "resolved" && (
                    <div className="grid gap-1 text-sm">
                      <p>Pedido feito sem conta. Confirme pelo telefone antes de remover.</p>
                      <p className="break-words">Telefone: {request.business_phone}</p>
                      <p className="break-words text-muted">
                        {listed?.error
                          ? "Não foi possível conferir as fichas deste telefone."
                          : listed?.data
                              ?.filter((row) =>
                                [row.contact_phone, row.secondary_phone].includes(
                                  request.business_phone,
                                ),
                              )
                              .map(
                                (row) =>
                                  `${row.display_name}${row.owner_user_id ? " (tem conta: não sai por aqui)" : ""}`,
                              )
                              .join(", ") || "Nenhuma ficha com este telefone."}
                      </p>
                    </div>
                  )}
                  {status !== "resolved" && request.provider_id !== null && (
                    <dl className="grid gap-2 text-sm">
                      <div>
                        <dt className="text-muted">Referência do pedido</dt>
                        <dd className="break-all">{request.id}</dd>
                      </div>
                      <div>
                        <dt className="text-muted">Contato informado</dt>
                        <dd className="break-words">
                          {request.requester_contact ?? "Indisponível"}
                        </dd>
                      </div>
                      {request.note && (
                        <div>
                          <dt className="text-muted">Mensagem</dt>
                          <dd className="break-words whitespace-pre-wrap">{request.note}</dd>
                        </div>
                      )}
                    </dl>
                  )}
                  {status === "open" && !canRemove && request.provider_id !== null && (
                    <p className="text-sm text-muted">
                      Confira a titularidade pelo canal de atendimento antes de decidir.
                    </p>
                  )}
                  {status === "verifying" && (
                    <p className="text-sm text-muted">
                      Registre a conclusão apenas depois do atendimento pelo canal responsável.
                    </p>
                  )}
                  {status !== "resolved" && request.provider_id === null && (
                    <>
                      <BusinessRequestDecision
                        decision="remove"
                        action={decideBusinessRequest.bind(null, request.id)}
                      />
                      <BusinessRequestDecision
                        decision="close"
                        action={decideBusinessRequest.bind(null, request.id)}
                      />
                    </>
                  )}
                  {status !== "resolved" && request.provider_id !== null && (
                    <BusinessRequestDecision
                      decision={status === "verifying" ? "close" : canRemove ? "remove" : "verify"}
                      action={decideBusinessRequest.bind(null, request.id)}
                    />
                  )}
                </li>
              )
            })}
          </ol>
          <nav aria-label="Páginas dos pedidos" className="flex gap-4">
            {page > 1 && (
              <Link
                href={queueHref(status, page - 1)}
                className="inline-flex min-h-11 items-center underline"
              >
                Anterior
              </Link>
            )}
            {(data?.length ?? 0) > PAGE_SIZE && page < 100_000 && (
              <Link
                href={queueHref(status, page + 1)}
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
