import { Avatar, Botao, LinhaAjuste, contar } from "@/ds"
import { abrirClube, abrirFolha, type SecaoClube } from "@/app/store"
import { meusClubes } from "@/app/clube"
import { avisosDe, categoriaDe, dataCheia, hojeE, mensalidadesDe, passou, restam, vale, vencido } from "@/data/clube"
import { LUGAR, type NomeLugar } from "./arte"
import { EtiquetaVinculo, FaixaVinculo, Moldura, blocoLista, useClube } from "./pecas"

const CARTOES: [SecaoClube, NomeLugar, string][] = [
  ["convidar", "portaria", "Convidar"],
  ["cardapio", "cantina", "Cardápio"],
]
const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).filter((_, i, a) => i === 0 || i === a.length - 1).map((p) => p[0]).join("").toUpperCase()

/* Tudo o que o clube oferece e não cabe no menu de baixo */
export function TelaMais() {
  const { e, v, d, clube } = useClube()
  const marcadas = d.reservas.filter((r) => vale(r) && !passou(r)).length
  const novos = avisosDe(d, clube.id).filter((a) => !d.lidos.includes(a.id)).length
  const conta = mensalidadesDe(d)[0]
  return (
    <Moldura titulo="Mais" aba="mais">
      {v && (
        <>
          <button type="button" onClick={() => abrirClube("familia")} className="toque mx-4 mt-1 flex w-[calc(100%-2rem)] flex-wrap items-center gap-3 rounded-folha bg-card p-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
            <Avatar foto={e.foto} iniciais={iniciais(e.nome) || undefined} />
            <span className="min-w-0 flex-1 basis-36">
              <b className="block text-subtitulo leading-6 font-semibold [overflow-wrap:anywhere]">{e.nome || "Sócio"}</b>
              <span className="block text-corpo-p leading-5 text-muted-foreground">{categoriaDe(v.categoria).nome}, {vencido(v) ? "venceu em" : "até"} {dataCheia(v.validade)}</span>
            </span>
            <EtiquetaVinculo v={v} />
          </button>
          <div className="pt-4 empty:hidden"><FaixaVinculo v={v} /></div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3 px-4 pt-4">
            {CARTOES.map(([id, lugar, nome]) => (
              <button key={id} type="button" onClick={() => abrirClube(id)} className="toque overflow-hidden rounded-folha bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                <img src={LUGAR[lugar]} alt="" draggable={false} className="block aspect-[4/3] w-full object-cover" />
                <span className="block px-3 pt-2.5 pb-3">
                  <b className="block text-corpo leading-6 font-semibold">{nome}</b>
                  <span className="block text-corpo-p leading-5 text-muted-foreground">{id === "convidar" ? `${contar(restam(d, v, hojeE()), "convite", "convites")} no mês` : "Retire no balcão"}</span>
                </span>
              </button>
            ))}
          </div>
          <div className={blocoLista + " mt-4"}>
            <LinhaAjuste icone="calendar_month" titulo="Minhas reservas" desc={marcadas ? contar(marcadas, "marcada", "marcadas") : "Nenhuma marcada"} onClick={() => abrirClube("reservas")} />
            <LinhaAjuste icone="payments" titulo="Mensalidade" desc={conta.estado === "paga" ? "Em dia" : conta.estado === "esperando" ? "Esperando o pagamento" : `Vence em ${dataCheia(conta.vence)}`} onClick={() => abrirClube("mensalidade")} />
            <LinhaAjuste icone="campaign" titulo="Avisos do clube" desc={novos ? contar(novos, "aviso novo", "avisos novos") : "Você já leu todos"} onClick={() => abrirClube("avisos")} />
            <LinhaAjuste icone="family_restroom" titulo="Família e associação" onClick={() => abrirClube("familia")} />
            <LinhaAjuste icone="forum" titulo="Falar com o clube" onClick={() => abrirClube("falar")} />
          </div>
          {meusClubes(e).length > 1 && <Botao variante="texto" className="mx-1 mt-3" onClick={() => abrirFolha({ tipo: "clube", qual: "escolher" })}>Trocar de clube</Botao>}
        </>
      )}
    </Moldura>
  )
}
