import Link from "next/link"
import { notFound } from "next/navigation"
import { requireOperatorId, UUID_RE } from "../../../../lib/admin/operator"
import { BUCKET_FOTOS_DAS_SUGESTOES } from "../../../../lib/providers/sugestoes-negocio"
import { createServerClient } from "../../../../lib/supabase/server"
import { QueryError } from "../../admissions/query-error"
import { decidirSugestao } from "./actions"
import { DecisaoDaSugestao } from "./decision-form"

export const dynamic = "force-dynamic"

export default async function BusinessSuggestionPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const client = createServerClient()
  const operador = await requireOperatorId(client)
  if (!operador) return null
  const { id } = await params
  if (!UUID_RE.test(id)) notFound()

  const { data, error } = await client.rpc("operator_read_provider_suggestion", {
    p_operator_id: operador,
    p_suggestion_id: id,
  })
  if (error) return <QueryError message="Não foi possível carregar a sugestão agora." />
  const sugestao = data?.[0]
  if (!sugestao) notFound()

  const foto = sugestao.photo_path
    ? await client.storage.from(BUCKET_FOTOS_DAS_SUGESTOES).createSignedUrl(sugestao.photo_path, 60)
    : null

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <Link href="/business-suggestions" className="inline-flex min-h-11 items-center underline">
        Voltar à fila
      </Link>
      <div>
        <h1 className="break-words text-2xl font-semibold">{sugestao.display_name}</h1>
        <p className="text-sm text-muted">
          {sugestao.city_name} · {sugestao.state_code}
        </p>
      </div>
      {foto?.error && <QueryError message="Não foi possível abrir a foto agora." />}
      {foto?.data?.signedUrl && (
        // biome-ignore lint/performance/noImgElement: a URL privada expira em 60 segundos e é entregue diretamente ao navegador.
        <img
          src={foto.data.signedUrl}
          alt="Foto enviada para análise do negócio"
          className="max-h-80 w-fit max-w-full rounded-xl object-contain"
          referrerPolicy="no-referrer"
        />
      )}
      {sugestao.similar_names.length > 0 && (
        <aside
          className="rounded-xl border border-border bg-surface p-4"
          aria-label="Nomes parecidos no bairro"
        >
          <h2 className="font-semibold">Nomes parecidos no mesmo bairro</h2>
          <ul className="mt-2 list-inside list-disc text-sm">
            {sugestao.similar_names.map((nome) => (
              <li key={nome}>{nome}</li>
            ))}
          </ul>
        </aside>
      )}
      <DecisaoDaSugestao
        action={decidirSugestao.bind(null, id)}
        sugestao={{
          nome: sugestao.display_name,
          categoria: sugestao.category,
          bairro: sugestao.neighborhood,
          telefone: sugestao.phone,
        }}
      />
    </section>
  )
}
