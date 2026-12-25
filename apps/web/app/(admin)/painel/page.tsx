import type { Route } from "next"
import Link from "next/link"
import { requireOperatorId } from "../../../lib/admin/operator"
import { carregarFila } from "../../../lib/admin/painel"
import { createServerClient } from "../../../lib/supabase/server"
import { EmptyState } from "../../components/bivaque/empty-state"
import { ErroDeCarga } from "./erro-de-carga"
import { CARTAO, LINK, PAGINA } from "./estilos"
import { resolvidosRecentes } from "./resolvidos"
import { prazo, quando, TIPOS, textosDaFila } from "./rotulos"

export const dynamic = "force-dynamic"

export default async function PainelPage() {
  const client = createServerClient()
  if (!(await requireOperatorId(client))) return null
  const [fila, resolvidos] = await Promise.all([carregarFila(), resolvidosRecentes(client)])
  if (!fila.ok && fila.error === "forbidden") return null
  const agora = Date.now()

  return (
    <section className={PAGINA} aria-labelledby="fila-titulo">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 id="fila-titulo" className="text-2xl font-semibold">
            Fila
          </h1>
          <p className="text-sm text-muted">
            {fila.ok
              ? fila.data.total === 1
                ? "1 caso esperando. O mais urgente vem primeiro."
                : `${fila.data.total} casos esperando. O mais urgente vem primeiro.`
              : "O que espera por você."}
          </p>
        </div>
        <a href="/painel" className={LINK}>
          Atualizar
        </a>
      </header>

      {!fila.ok ? (
        <ErroDeCarga mensagem="A fila não respondeu agora." href="/painel" />
      ) : fila.data.items.length === 0 ? (
        <EmptyState
          title="Nada esperando por você"
          description="Documentos, pedidos de ajuda, denúncias e sugestões aparecem aqui."
        />
      ) : (
        <ol className="flex flex-col gap-3">
          {fila.data.items.map((item) => {
            const { titulo, detalhe } = textosDaFila(item)
            const limite = prazo(item, agora)
            const href =
              item.kind === "document" && item.memberId
                ? `/painel/${item.kind}/${item.id}?m=${item.memberId}`
                : `/painel/${item.kind}/${item.id}`
            return (
              <li key={`${item.kind}-${item.id}`}>
                <Link
                  href={href as Route}
                  prefetch={false}
                  className={`${CARTAO} flex flex-col gap-1 hover:bg-[var(--semantic-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--semantic-focus)]`}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold uppercase tracking-wide text-muted">
                      {TIPOS[item.kind]}
                    </span>
                    <span
                      className={
                        limite.vencido ? "font-semibold text-[var(--danger)]" : "text-muted"
                      }
                    >
                      {limite.texto}
                    </span>
                  </span>
                  {item.priority === 0 && (
                    <span className="text-xs font-semibold text-[var(--danger)]">
                      Relato de segurança
                    </span>
                  )}
                  <span className="break-words font-semibold">{titulo}</span>
                  {detalhe && (
                    <span className="line-clamp-2 break-words text-sm text-muted">{detalhe}</span>
                  )}
                </Link>
              </li>
            )
          })}
        </ol>
      )}
      {fila.ok && fila.data.total > fila.data.items.length && (
        <p className="text-sm text-muted">
          Mostrando os {fila.data.items.length} mais urgentes de {fila.data.total}.
        </p>
      )}

      <details className={CARTAO}>
        <summary className="min-h-11 cursor-pointer text-sm font-medium leading-11">
          Resolvidos recentemente
        </summary>
        {resolvidos === null ? (
          <p className="text-sm">Não foi possível carregar o registro agora.</p>
        ) : resolvidos.length === 0 ? (
          <p className="text-sm text-muted">Nenhuma ação registrada ainda.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {resolvidos.map((r) => (
              <li key={r.id}>
                <Link
                  href={r.href as Route}
                  prefetch={false}
                  className={`${LINK} w-full justify-between gap-3`}
                >
                  <span>{r.acao}</span>
                  <time className="text-muted" dateTime={r.quando}>
                    {quando(r.quando)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  )
}
