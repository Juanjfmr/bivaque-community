import cartao from "@/assets/clube/cartao.webp"
import { Icon, LinhaAjuste } from "@/ds"
import { abrirClube, abrirFolha, nivel, useEstado } from "@/app/store"
import { escolherClube, meusClubes } from "@/app/clube"
import { clubeDe, diaCurto, passou, periodo, podeUsar, espacoDe, vale, vencido } from "@/data/clube"

/* um clube abre direto; mais de um pede a escolha */
function abrirMeuClube(ids: string[]) {
  if (ids.length > 1) return abrirFolha({ tipo: "clube", qual: "escolher" })
  escolherClube(ids[0])
  abrirClube("inicio")
}
/* Cartão no Explorar: só para o sócio com vínculo ativo */
export function CartaoClube() {
  const e = useEstado()
  if (e.cidade === "belem" || e.visitante || e.cidadeNova) return null
  const clubes = meusClubes(e).filter(podeUsar)
  if (!clubes.length) return null
  const proxima = clubes
    .flatMap((v) => (e.clube.dados[v.clube]?.reservas || []).filter((r) => vale(r) && !passou(r)))
    .sort((a, b) => (a.data + a.ini).localeCompare(b.data + b.ini))[0]
  return (
    <section aria-label="Meu clube" className="px-4 pt-6">
      <button type="button" onClick={() => abrirMeuClube(clubes.map((v) => v.clube))} className="toque block w-full overflow-hidden rounded-folha bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
        <img src={cartao} alt="" width={900} height={372} draggable={false} className="block h-auto w-full" />
        <span className="flex items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1">
            <b className="disp block text-titulo-3 leading-7 font-semibold">{clubes.length > 1 ? "Meus clubes" : clubeDe(clubes[0].clube).nome}</b>
            <span className="block text-corpo-p leading-5 text-muted-foreground">
              {proxima ? `${espacoDe(proxima.espaco).nome}: ${diaCurto(proxima.data).toLowerCase()}, ${periodo(proxima.ini, proxima.fim)}` : "Reservas, convites, jogos e eventos"}
            </span>
          </span>
          <Icon name="chevron_right" className="text-muted-foreground" />
        </span>
      </button>
    </section>
  )
}
/* Linha em Você: abre o clube, a renovação ou o pedido de entrada */
export function LinhaClube() {
  const e = useEstado()
  const clubes = meusClubes(e)
  const analise = nivel(e) === 2 ? e.clube.vinculos.find((v) => v.estado === "analise") : undefined
  if (clubes.length)
    return (
      <LinhaAjuste
        icone="pool"
        titulo={clubes.length > 1 ? "Meus clubes" : "Meu clube"}
        desc={clubes.length > 1 ? clubes.map((v) => clubeDe(v.clube).nome).join(" e ") : clubeDe(clubes[0].clube).nome + (vencido(clubes[0]) ? ". Associação vencida" : "")}
        onClick={() => abrirMeuClube(clubes.map((v) => v.clube))}
      />
    )
  return <LinhaAjuste icone="pool" titulo="Entrar em um clube" desc={analise ? `${clubeDe(analise.clube).nome}. Pedido em análise` : "Peça para ser sócio de um clube militar."} onClick={() => abrirClube("entrar")} />
}
