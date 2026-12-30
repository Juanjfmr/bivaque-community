import type { Route } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { requireOperatorId } from "../../../../../lib/admin/operator"
import { createServerClient } from "../../../../../lib/supabase/server"
import { EmptyState } from "../../../../components/bivaque/empty-state"
import { AcoesDoCaso } from "../../acoes-do-caso"
import { lerCaso } from "../../caso"
import { ErroDeCarga } from "../../erro-de-carga"
import { BOTAO, CARTAO, LINK, PAGINA } from "../../estilos"
import { Historico } from "../../historico"
import { resolverCaso } from "../../resolver"
import { ehTipo, TIPOS } from "../../rotulos"

export const dynamic = "force-dynamic"

function Voltar() {
  return (
    <Link href={"/painel" as Route} className={`${LINK} self-start`}>
      ← Voltar à fila
    </Link>
  )
}

export default async function CasoPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string; id: string }>
  searchParams: Promise<{ m?: string }>
}) {
  const client = createServerClient()
  const operador = await requireOperatorId(client)
  if (!operador) return null
  const { kind, id } = await params
  const { m } = await searchParams
  const caso = ehTipo(kind)
    ? await lerCaso(client, operador, kind, id, m ?? null)
    : "nao-encontrado"
  if (typeof caso === "object" && "irPara" in caso) redirect(caso.irPara as Route)

  if (caso === "erro" || caso === "nao-encontrado" || !ehTipo(kind)) {
    return (
      <section className={PAGINA}>
        <Voltar />
        {caso === "erro" ? (
          <ErroDeCarga mensagem="Este caso não respondeu agora." href={`/painel/${kind}/${id}`} />
        ) : (
          <EmptyState title="Não encontrei este caso" description="Confira o endereço." />
        )}
      </section>
    )
  }

  return (
    <section className={PAGINA} aria-labelledby="caso-titulo">
      <Voltar />
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{TIPOS[kind]}</p>
        <h1 id="caso-titulo" className="break-words text-2xl font-semibold">
          {caso.titulo}
        </h1>
      </header>

      {caso.avisos.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm font-medium">
          {caso.avisos.map((aviso) => (
            <li key={aviso}>{aviso}</li>
          ))}
        </ul>
      )}

      {(caso.fatos.length > 0 || caso.textos.length > 0 || caso.links.length > 0 || caso.foto) && (
        <div className={`${CARTAO} flex flex-col gap-3`}>
          {caso.textos.map((t) => (
            <div key={t.titulo}>
              <h2 className="text-sm font-semibold">{t.titulo}</h2>
              <p className="whitespace-pre-wrap break-words">{t.texto}</p>
            </div>
          ))}
          {caso.foto && (
            // biome-ignore lint/performance/noImgElement: a URL privada expira em 60 segundos e é entregue direto ao navegador.
            <img
              src={caso.foto}
              alt="Foto enviada para análise"
              className="max-h-80 w-fit max-w-full rounded-xl object-contain"
              referrerPolicy="no-referrer"
            />
          )}
          {caso.fatos.length > 0 && (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {caso.fatos.map(([rotulo, valor]) => (
                <div key={`${rotulo}-${valor}`}>
                  <dt className="text-muted">{rotulo}</dt>
                  <dd className="break-words">{valor}</dd>
                </div>
              ))}
            </dl>
          )}
          {caso.links.map((link) =>
            link.externo ? (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className={link.botao ? `${BOTAO} self-start` : `${LINK} break-all`}
              >
                {link.rotulo}
              </a>
            ) : (
              <Link key={link.href} href={link.href as Route} className={LINK}>
                {link.rotulo}
              </Link>
            ),
          )}
        </div>
      )}

      {caso.memberId && (
        <Link
          href={`/painel/membros/${caso.memberId}` as Route}
          prefetch={false}
          className={`${LINK} self-start`}
        >
          Abrir a ficha da pessoa
        </Link>
      )}

      <AcoesDoCaso
        key={`${kind}-${id}`}
        action={resolverCaso.bind(null, kind, id)}
        acoes={caso.acoes}
        aberto={caso.aberto}
        memberId={caso.memberId}
      />

      <Historico eventos={caso.historico} />
    </section>
  )
}
