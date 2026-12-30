import type { Route } from "next"
import Link from "next/link"
import { requireOperatorId } from "../../../../../lib/admin/operator"
import { carregarHistorico, type FichaDeMembro, lerFicha } from "../../../../../lib/admin/painel"
import { createServerClient } from "../../../../../lib/supabase/server"
import { EmptyState } from "../../../../components/bivaque/empty-state"
import { ErroDeCarga } from "../../erro-de-carga"
import { CARTAO, LINK, PAGINA } from "../../estilos"
import { Historico } from "../../historico"
import { mudarSuspensao } from "../../resolver"
import {
  passoDoCadastro,
  quando,
  rotuloDoCasoLigado,
  SITUACOES_DA_VERIFICACAO,
} from "../../rotulos"
import { Suspensao } from "../../suspensao"

export const dynamic = "force-dynamic"

const CONTEUDO: [keyof FichaDeMembro["content"], string][] = [
  ["posts", "Publicações"],
  ["comments", "Comentários"],
  ["questions", "Perguntas"],
  ["replies", "Respostas"],
  ["listings", "Anúncios"],
  ["events", "Eventos"],
  ["groups", "Grupos criados"],
]

const SITUACAO_DO_VINCULO = {
  active: "ativa",
  suspended: "suspensa",
  deletion_requested: "pediu exclusão",
}

function Voltar() {
  return (
    <Link href={"/painel/membros" as Route} className={`${LINK} self-start`}>
      ← Voltar aos membros
    </Link>
  )
}

export default async function FichaPage({ params }: { params: Promise<{ userId: string }> }) {
  const client = createServerClient()
  if (!(await requireOperatorId(client))) return null
  const { userId } = await params
  const ficha = await lerFicha(userId)
  if (!ficha.ok) {
    if (ficha.error === "forbidden") return null
    return (
      <section className={PAGINA}>
        <Voltar />
        {ficha.error === "unavailable" ? (
          <ErroDeCarga mensagem="A ficha não respondeu agora." href={`/painel/membros/${userId}`} />
        ) : (
          <EmptyState title="Conta não encontrada" description="Ela pode ter sido excluída." />
        )}
      </section>
    )
  }
  const f = ficha.data
  const historico = await carregarHistorico(f.history_target_ids)
  const situacao = f.verification?.status
  const fatos: [string, string][] = [
    ["Entrou em", quando(f.joined_at)],
    ["Cidade", f.city ? `${f.city.name} · ${f.city.state}` : "Não escolheu"],
    [
      "Verificação",
      situacao
        ? `${SITUACOES_DA_VERIFICACAO[situacao] ?? situacao}${f.verification?.decided_at ? ` em ${quando(f.verification.decided_at)}` : ""}`
        : "Não começou",
    ],
    ["Cadastro", passoDoCadastro(f.signup)],
    ["Denúncias recebidas", String(f.reports.received)],
    ["Denúncias feitas", String(f.reports.made)],
  ]

  return (
    <section className={PAGINA} aria-labelledby="ficha-titulo">
      <Voltar />
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Ficha</p>
        <h1 id="ficha-titulo" className="break-words text-2xl font-semibold">
          {f.display_name ?? "Sem nome"}
        </h1>
      </header>

      {f.suspension && (
        <p className="text-sm font-semibold text-[var(--danger)]">
          Conta suspensa desde {quando(f.suspension.since)}
          {f.suspension.expires_at ? `, até ${quando(f.suspension.expires_at)}` : ", sem prazo"}.
        </p>
      )}
      {f.deletion && (
        <p className="text-sm font-semibold">
          Pediu exclusão em {quando(f.deletion.requested_at)}; apaga até {quando(f.deletion.due_at)}
          .
        </p>
      )}

      <dl className={`${CARTAO} grid gap-2 text-sm sm:grid-cols-2`}>
        {fatos.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt className="text-muted">{rotulo}</dt>
            <dd className="break-words">{valor}</dd>
          </div>
        ))}
      </dl>

      {(situacao === "pending" || situacao === "temporary_error") && (
        <Link
          href={`/painel/verification/${userId}` as Route}
          prefetch={false}
          className={`${LINK} self-start`}
        >
          Abrir a verificação
        </Link>
      )}

      <section aria-labelledby="conteudo-titulo" className={CARTAO}>
        <h2 id="conteudo-titulo" className="font-semibold">
          O que publicou
        </h2>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {CONTEUDO.map(([chave, rotulo]) => (
            <div key={chave}>
              <dt className="text-muted">{rotulo}</dt>
              <dd>{f.content[chave]}</dd>
            </div>
          ))}
        </dl>
      </section>

      {f.family.length > 0 && (
        <section aria-labelledby="familia-titulo" className={CARTAO}>
          <h2 id="familia-titulo" className="font-semibold">
            Família
          </h2>
          <ul>
            {f.family.map((v) => (
              <li key={v.user_id}>
                <Link
                  href={`/painel/membros/${v.user_id}` as Route}
                  prefetch={false}
                  className={LINK}
                >
                  {v.display_name ?? "Sem nome"} ·{" "}
                  {v.role === "holder" ? "dependente desta conta" : "titular desta conta"} ·{" "}
                  {SITUACAO_DO_VINCULO[v.status]}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {f.cases.length > 0 && (
        <section aria-labelledby="casos-titulo" className={CARTAO}>
          <h2 id="casos-titulo" className="font-semibold">
            Chamados e denúncias
          </h2>
          <ul className="flex flex-col divide-y divide-border">
            {f.cases.map((c) => (
              <li key={`${c.kind}-${c.id}`}>
                <Link
                  href={`/painel/${c.kind}/${c.id}` as Route}
                  prefetch={false}
                  className={`${LINK} w-full justify-between gap-3`}
                >
                  <span>{rotuloDoCasoLigado(c)}</span>
                  <time className="shrink-0 text-muted" dateTime={c.created_at}>
                    {quando(c.created_at)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Suspensao action={mudarSuspensao.bind(null, userId)} suspensa={Boolean(f.suspension)} />

      <Historico eventos={historico.ok ? historico.data : null} />
    </section>
  )
}
