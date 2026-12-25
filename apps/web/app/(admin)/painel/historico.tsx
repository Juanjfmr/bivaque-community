import type { EventoDoCaso } from "../../../lib/admin/painel"
import { CARTAO } from "./estilos"
import { ACOES, quando } from "./rotulos"

export function Historico({ eventos }: { eventos: EventoDoCaso[] | null }) {
  return (
    <section aria-labelledby="registro-titulo" className={CARTAO}>
      <h2 id="registro-titulo" className="font-semibold">
        Registro das ações
      </h2>
      {eventos === null ? (
        <p className="mt-2 text-sm">Não foi possível carregar o registro agora.</p>
      ) : eventos.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Nenhuma ação registrada ainda.</p>
      ) : (
        <ol className="mt-2 flex flex-col gap-3">
          {eventos.map((e) => (
            <li key={e.id} className="text-sm">
              <p className="font-medium">{ACOES[e.action] ?? e.action}</p>
              <p className="break-words text-muted">
                <time dateTime={e.createdAt}>{quando(e.createdAt)}</time> ·{" "}
                {e.actorEmail ?? "sistema"}
                {e.expiresAt ? ` · até ${quando(e.expiresAt)}` : ""}
              </p>
              {e.reason && <p className="whitespace-pre-wrap break-words">{e.reason}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
