import type { Route } from "next"
import Link from "next/link"
import { requireOperatorId } from "../../../../lib/admin/operator"
import { buscarMembros } from "../../../../lib/admin/painel"
import { createServerClient } from "../../../../lib/supabase/server"
import { EmptyState } from "../../../components/bivaque/empty-state"
import { ErroDeCarga } from "../erro-de-carga"
import { BOTAO_PRINCIPAL, CAMPO, CARTAO, PAGINA } from "../estilos"
import { quando } from "../rotulos"
import { contasSuspensas } from "../suspensas"

export const dynamic = "force-dynamic"

function Linha({ href, nome, detalhe }: { href: string; nome: string; detalhe: string }) {
  return (
    <li>
      <Link
        href={href as Route}
        prefetch={false}
        className={`${CARTAO} flex min-h-11 flex-col hover:bg-[var(--semantic-surface-hover)]`}
      >
        <span className="break-words font-semibold">{nome}</span>
        <span className="text-sm text-muted">{detalhe}</span>
      </Link>
    </li>
  )
}

export default async function MembrosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const client = createServerClient()
  if (!(await requireOperatorId(client))) return null
  const { q } = await searchParams
  const termo = (typeof q === "string" ? q : "").trim().slice(0, 320)
  const curto = termo.length > 0 && termo.length < 3
  const [busca, suspensas] = await Promise.all([
    termo.length >= 3 ? buscarMembros(termo) : null,
    termo.length >= 3 ? null : contasSuspensas(client),
  ])

  return (
    <section className={PAGINA} aria-labelledby="membros-titulo">
      <h1 id="membros-titulo" className="text-2xl font-semibold">
        Membros
      </h1>
      <search>
        <form method="get" action="/painel/membros" className="flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="busca">
            Buscar por nome ou e-mail
          </label>
          <input
            id="busca"
            type="search"
            name="q"
            defaultValue={termo}
            required
            minLength={3}
            maxLength={320}
            placeholder="Nome ou e-mail completo"
            className={CAMPO}
          />
          <button type="submit" className={BOTAO_PRINCIPAL}>
            Buscar
          </button>
        </form>
      </search>
      {curto && <p className="text-sm">Digite pelo menos 3 letras.</p>}
      {busca && !busca.ok && (
        <ErroDeCarga
          mensagem="A busca não respondeu agora."
          href={`/painel/membros?q=${encodeURIComponent(termo)}`}
        />
      )}
      {busca?.ok &&
        (busca.data.membros.length === 0 ? (
          <EmptyState
            title="Ninguém encontrado"
            description="Confira a grafia. Para buscar por e-mail, escreva o endereço inteiro."
          />
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Resultados">
            {busca.data.membros.map((m) => (
              <Linha
                key={m.userId}
                href={`/painel/membros/${m.userId}`}
                nome={m.displayName ?? "Sem nome"}
                detalhe={`${m.city ? `${m.city} · ${m.state}` : "Sem cidade"}${m.suspended ? " · Suspensa" : ""}`}
              />
            ))}
          </ul>
        ))}
      {busca?.ok && busca.data.temMais && (
        <p className="text-sm text-muted">
          Há mais de 20 resultados. Escreva mais do nome ou o e-mail completo.
        </p>
      )}

      {termo.length < 3 && (
        <section aria-labelledby="suspensas-titulo" className="flex flex-col gap-3">
          <h2 id="suspensas-titulo" className="font-semibold">
            Contas suspensas
          </h2>
          {suspensas === null ? (
            <ErroDeCarga mensagem="A lista não respondeu agora." href="/painel/membros" />
          ) : suspensas.length === 0 ? (
            <p className="text-sm text-muted">Nenhuma conta suspensa.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {suspensas.map((s) => (
                <Linha
                  key={s.userId}
                  href={`/painel/membros/${s.userId}`}
                  nome={s.nome}
                  detalhe={s.ate ? `Até ${quando(s.ate)}` : "Sem prazo"}
                />
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  )
}
