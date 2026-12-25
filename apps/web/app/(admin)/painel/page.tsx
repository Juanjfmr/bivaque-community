import type { Route } from "next"
import Link from "next/link"
import { requireOperatorId } from "../../../lib/admin/operator"
import { carregarFila, type ItemDaFila } from "../../../lib/admin/painel"
import { createServerClient } from "../../../lib/supabase/server"
import { EmptyState } from "../../components/bivaque/empty-state"
import { cadastrosEmAnalise } from "./em-analise"
import { ErroDeCarga } from "./erro-de-carga"
import { CARTAO, LINK, PAGINA } from "./estilos"
import { resolvidosRecentes } from "./resolvidos"
import { prazo, quando, semNome, TIPOS, textosDaFila } from "./rotulos"

export const dynamic = "force-dynamic"

const RESUMO = "min-h-11 cursor-pointer text-sm font-medium leading-11"

function Cartao({ item, agora }: { item: ItemDaFila; agora: number }) {
  const { titulo, detalhe } = textosDaFila(item)
  const limite = prazo(item, agora)
  const href =
    item.kind === "document" && item.memberId
      ? `/painel/${item.kind}/${item.id}?m=${item.memberId}`
      : `/painel/${item.kind}/${item.id}`
  return (
    <li>
      <Link
        href={href as Route}
        prefetch={false}
        className={`${CARTAO} flex flex-col gap-1 hover:bg-[var(--semantic-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--semantic-focus)]`}
      >
        <span className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold uppercase tracking-wide text-muted">
            {TIPOS[item.kind]}
          </span>
          <span className={limite.vencido ? "font-semibold text-[var(--danger)]" : "text-muted"}>
            {limite.texto}
          </span>
        </span>
        {item.priority === 0 && (
          <span className="text-xs font-semibold text-[var(--danger)]">Relato de segurança</span>
        )}
        <span className="break-words font-semibold">{semNome(titulo, item.signupAt)}</span>
        {detalhe && <span className="line-clamp-2 break-words text-sm text-muted">{detalhe}</span>}
      </Link>
    </li>
  )
}

const pagina = (valor: string | string[] | undefined) => {
  const n = Number(valor)
  return Number.isInteger(n) && n > 1 && n <= 10_000 ? n : 1
}

export default async function PainelPage({
  searchParams,
}: {
  searchParams?: Promise<{ pagina?: string | string[]; resolvidos?: string | string[] }>
} = {}) {
  const client = createServerClient()
  if (!(await requireOperatorId(client))) return null
  const params = (await searchParams) ?? {}
  const atual = pagina(params.pagina)
  const atualResolvidos = pagina(params.resolvidos)
  const [fila, resolvidos, analise] = await Promise.all([
    carregarFila(atual),
    resolvidosRecentes(client, atualResolvidos),
    cadastrosEmAnalise(client),
  ])
  if (!fila.ok && fila.error === "forbidden") return null
  const agora = Date.now()
  const itens = fila.ok ? fila.data.items : []
  const paraDecidir = itens.filter((i) => i.priority !== 3)
  const comFalha = itens.filter((i) => i.priority === 3)
  const esperando = fila.ok ? fila.data.total - fila.data.falhas : 0
  const falhas = fila.ok ? fila.data.falhas : 0
  const rotuloDasFalhas =
    falhas === 1
      ? "1 verificação com falha temporária"
      : `${falhas} verificações com falha temporária`

  return (
    <section className={PAGINA} aria-labelledby="fila-titulo">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 id="fila-titulo" className="text-2xl font-semibold">
            Fila
          </h1>
          <p className="text-sm text-muted">
            {!fila.ok
              ? "O que espera por você."
              : esperando === 1
                ? "1 caso esperando. O mais urgente vem primeiro."
                : `${esperando} casos esperando. O mais urgente vem primeiro.`}
          </p>
        </div>
        <a href="/painel" className={LINK}>
          Atualizar
        </a>
      </header>

      {!fila.ok ? (
        <ErroDeCarga mensagem="A fila não respondeu agora." href="/painel" />
      ) : itens.length === 0 && atual === 1 ? (
        <EmptyState
          title="Nada esperando por você"
          description="Documentos, pedidos de ajuda, denúncias e sugestões aparecem aqui."
        />
      ) : (
        <>
          {paraDecidir.length > 0 && (
            <ol className="flex flex-col gap-3">
              {paraDecidir.map((item) => (
                <Cartao key={`${item.kind}-${item.id}`} item={item} agora={agora} />
              ))}
            </ol>
          )}
          {comFalha.length > 0 ? (
            <details className={CARTAO}>
              <summary className={RESUMO}>{rotuloDasFalhas}</summary>
              <ol className="flex flex-col gap-3">
                {comFalha.map((item) => (
                  <Cartao key={item.id} item={item} agora={agora} />
                ))}
              </ol>
            </details>
          ) : (
            falhas > 0 && <p className="text-sm text-muted">{rotuloDasFalhas} no fim da fila.</p>
          )}
        </>
      )}
      {fila.ok && (atual > 1 || fila.data.temMais) && (
        <nav aria-label="Páginas da fila" className="flex gap-6">
          {atual > 1 && (
            <Link href={`/painel?pagina=${atual - 1}` as Route} className={LINK}>
              Anteriores
            </Link>
          )}
          {fila.data.temMais && (
            <Link href={`/painel?pagina=${atual + 1}` as Route} className={LINK}>
              Ver mais
            </Link>
          )}
        </nav>
      )}

      {(analise === null || analise.total > 0) && (
        <details className={CARTAO}>
          <summary className={RESUMO}>
            Cadastros em análise{analise ? ` (${analise.total})` : ""}
          </summary>
          {analise === null ? (
            <p className="text-sm">Não foi possível carregar a lista agora.</p>
          ) : (
            <>
              <ul className="flex flex-col divide-y divide-border">
                {analise.itens.map((c) => (
                  <li key={c.userId}>
                    <Link
                      href={`/painel/verification/${c.userId}` as Route}
                      prefetch={false}
                      className={`${LINK} w-full justify-between gap-3`}
                    >
                      <span className="break-words">{c.nome ?? "Sem nome"}</span>
                      <time className="shrink-0 text-muted" dateTime={c.desde}>
                        {quando(c.desde)}
                      </time>
                    </Link>
                  </li>
                ))}
              </ul>
              {analise.total > analise.itens.length && (
                <p className="text-sm text-muted">
                  Mostrando os {analise.itens.length} mais antigos de {analise.total}.
                </p>
              )}
            </>
          )}
        </details>
      )}

      <details className={CARTAO} open={atualResolvidos > 1}>
        <summary className={RESUMO}>Resolvidos recentemente</summary>
        {resolvidos === null ? (
          <p className="text-sm">Não foi possível carregar o registro agora.</p>
        ) : resolvidos.itens.length === 0 ? (
          <p className="text-sm text-muted">Nenhuma ação registrada ainda.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {resolvidos.itens.map((r) => (
              <li key={r.id}>
                <Link
                  href={r.href as Route}
                  prefetch={false}
                  className={`${LINK} w-full justify-between gap-3 py-2`}
                >
                  <span className="flex min-w-0 flex-col">
                    <span>{r.acao}</span>
                    <span className="break-all text-muted">{r.quem}</span>
                  </span>
                  <time className="shrink-0 text-muted" dateTime={r.quando}>
                    {quando(r.quando)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {resolvidos && (atualResolvidos > 1 || resolvidos.temMais) && (
          <nav aria-label="Páginas dos resolvidos" className="flex gap-6">
            {atualResolvidos > 1 && (
              <Link href={`/painel?resolvidos=${atualResolvidos - 1}` as Route} className={LINK}>
                Mais novos
              </Link>
            )}
            {resolvidos.temMais && (
              <Link href={`/painel?resolvidos=${atualResolvidos + 1}` as Route} className={LINK}>
                Mais antigos
              </Link>
            )}
          </nav>
        )}
      </details>
    </section>
  )
}
