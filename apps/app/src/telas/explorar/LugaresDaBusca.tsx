import { useState } from "react"
import type { LugarDaBusca } from "@/lib/dados/inicio"
import {
  fontesDosLugares,
  iconeDoLugar,
  LIMITE_POR_BLOCO,
  resumoDoLugar,
  telefoneDoLugar,
} from "@/src/busca/locais"
import { AreaToque, Botao, Folha, FolhaCabecalho, Icon } from "@/src/ds"

/** Saúde e escolas da lista oficial. Não há página do lugar: o toque abre o que a busca trouxe. */
export function LugaresDaBusca({
  lugares,
  termo,
  cidade,
  max,
  aoVerTodos,
  aoAbrir,
  perguntar,
}: {
  lugares: readonly LugarDaBusca[]
  termo: string
  cidade: string
  max: number
  aoVerTodos: () => void
  /** o termo entra nos recentes */
  aoAbrir: () => void
  perguntar: (titulo: string) => void
}) {
  const [aberto, setAberto] = useState<LugarDaBusca | null>(null)
  return (
    <section aria-label="Saúde e escolas" className="px-4 pt-4">
      <h2 className="disp text-titulo-3 leading-7">Saúde e escolas</h2>
      <div className="divide-y divide-linha">
        {lugares.slice(0, max).map((lugar) => (
          <div key={lugar.id}>
            <AreaToque
              onClick={() => {
                aoAbrir()
                setAberto(lugar)
              }}
              className="flex items-center gap-3 rounded-grande py-3"
            >
              <span className="grid size-14 flex-none place-items-center rounded-grande bg-secondary text-secondary-foreground">
                <Icon name={iconeDoLugar(lugar)} />
              </span>
              <span className="min-w-0 flex-1 wrap-break-word">
                <b className="block text-corpo font-semibold">{lugar.nome}</b>
                <span className="block text-corpo-p text-muted-foreground">
                  {[lugar.tipo, lugar.bairro].filter(Boolean).join(", ")}
                </span>
                {lugar.faz.length > 0 && (
                  <span className="block truncate text-corpo-p text-muted-foreground">
                    {resumoDoLugar(lugar, termo)}
                  </span>
                )}
              </span>
              <Icon name="chevron_right" className="text-muted-foreground" />
            </AreaToque>
          </div>
        ))}
      </div>
      {lugares.length > max && (
        <Botao
          variante="tonal"
          iconeDireita="arrow_forward"
          className="mt-2"
          onClick={() => {
            aoAbrir()
            aoVerTodos()
          }}
        >
          {lugares.length >= LIMITE_POR_BLOCO
            ? "Ver mais lugares"
            : `Ver os ${lugares.length} lugares`}
        </Botao>
      )}
      <p className="flex items-start gap-2 pt-3 text-corpo-p text-muted-foreground">
        <Icon name="info" className="flex-none text-primary" />
        <span className="min-w-0">
          Lista oficial: {fontesDosLugares(lugares)}. Os lugares ainda não confirmaram os dados nem
          o telefone: ligue antes de ir.
        </span>
      </p>
      <FolhaDoLugar
        lugar={aberto}
        cidade={cidade}
        onFechar={() => setAberto(null)}
        perguntar={perguntar}
      />
    </section>
  )
}

function FolhaDoLugar({
  lugar,
  cidade,
  onFechar,
  perguntar,
}: {
  lugar: LugarDaBusca | null
  cidade: string
  onFechar: () => void
  perguntar: (titulo: string) => void
}) {
  return (
    <Folha aberta={lugar !== null} onFechar={onFechar}>
      {lugar !== null && <DetalheDoLugar lugar={lugar} cidade={cidade} perguntar={perguntar} />}
    </Folha>
  )
}

function DetalheDoLugar({
  lugar,
  cidade,
  perguntar,
}: {
  lugar: LugarDaBusca
  cidade: string
  perguntar: (titulo: string) => void
}) {
  const telefone = telefoneDoLugar(lugar.telefone)
  return (
    <div className="min-h-0 overflow-y-auto pb-6">
      <FolhaCabecalho titulo={lugar.nome} descricao={lugar.tipo} />
      <div className="grid gap-6 px-6 pt-2">
        <div className="flex items-start gap-3 rounded-folha bg-secondary p-4 text-secondary-foreground">
          <Icon name="info" className="flex-none text-primary" />
          <p className="min-w-0 text-corpo-p">
            <b className="block text-corpo font-semibold">
              Este lugar ainda não confirmou os dados
            </b>
            Ligue antes de ir. Fonte: {lugar.fonte}.
          </p>
        </div>
        {lugar.faz.length > 0 && (
          <section>
            <h3 className="disp text-titulo-3">
              {lugar.area === "school" ? "Etapas de ensino" : "Especialidades"}
            </h3>
            <ul className="grid gap-2 pt-2">
              {lugar.faz.map((item) => (
                <li key={item} className="flex items-start gap-3 text-corpo">
                  <Icon name="check" className="flex-none text-primary" />
                  <span className="min-w-0 wrap-break-word">{item}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3 className="disp text-titulo-3">Onde fica</h3>
          <p className="flex items-start gap-3 pt-2 text-corpo">
            <Icon name="location_on" className="flex-none text-primary" />
            {[lugar.bairro, cidade].filter(Boolean).join(", ")}
          </p>
          <p className="flex items-start gap-3 pt-2 text-corpo">
            <Icon name="smartphone" className="flex-none text-primary" />
            {telefone === null ? (
              "Telefone não informado"
            ) : (
              <span className="min-w-0">
                <span className="num block">{telefone.visivel}</span>
                <span className="block text-corpo-p text-muted-foreground">
                  Número da lista oficial, não verificado
                </span>
              </span>
            )}
          </p>
        </section>
        <div className="grid gap-2">
          <Botao cheio icone="forum" onClick={() => perguntar(`Alguém conhece ${lugar.nome}?`)}>
            Perguntar às famílias
          </Botao>
          {telefone !== null && (
            <Botao variante="texto" cheio onClick={() => window.location.assign(telefone.href)}>
              Ligar
            </Botao>
          )}
        </div>
      </div>
    </div>
  )
}
