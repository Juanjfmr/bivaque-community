import * as React from "react"
import { Botao, Estado, Etiqueta, Segmentado, contar } from "@/ds"
import { abrirClube, abrirFolha } from "@/app/store"
import { avisosDe, diaCurto, eventosDe, faltamNoJogo, hora, jogosDe, passou, turmasDe, vagasDaTurma, vagasDoEvento, type Jogo } from "@/data/clube"
import { nomeDe } from "./gente"
import { LUGAR, LUGAR_DA_TURMA, LUGAR_DO_EVENTO, lugarDoEspaco } from "./arte"
import { FaixaVinculo, Linha, Marca, Moldura, Vagas, blocoLista, useClube } from "./pecas"

const cartao = "toque block w-full overflow-hidden rounded-folha bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"

/* Agenda do clube: eventos, jogos que precisam de gente e aulas */
export function TelaAgenda({ alvo }: { alvo?: string }) {
  const { v, pode } = useClube()
  const [aba, setAba] = React.useState(alvo || "eventos")
  return (
    <Moldura titulo="Agenda" aba="agenda">
      <Segmentado id="clube-agenda" rotulo="O que ver" className="mx-4 mt-1 mb-4" ops={[["eventos", "Eventos"], ["jogos", "Jogos"], ["aulas", "Aulas"]]} valor={aba} onChange={setAba} />
      {v && !pode && <div className="pb-4"><FaixaVinculo v={v} /></div>}
      {aba === "eventos" ? <Eventos /> : aba === "jogos" ? <Jogos /> : <Aulas />}
    </Moldura>
  )
}

function Eventos() {
  const { d, clube } = useClube()
  const lista = eventosDe(d, clube.id).filter((x) => !passou(x))
  if (!lista.length) return <Estado ilustracao="festas" titulo="Nenhum evento marcado" descricao="Quando o clube marcar um, ele aparece aqui." />
  return (
    <div className="grid gap-4 px-4">
      {lista.map((x) => {
        const vagas = vagasDoEvento(x, d)
        const vao = d.presencas[x.id]?.length || 0
        return (
          <button key={x.id} type="button" className={cartao} onClick={() => abrirFolha({ tipo: "clube", qual: "evento", id: x.id })}>
            <img src={LUGAR_DO_EVENTO[x.id]} alt="" draggable={false} className="block aspect-[16/9] w-full object-cover" />
            <span className="block p-4">
              <span className="block text-corpo-p leading-5 font-semibold text-primary">{diaCurto(x.data)}, {hora(x.ini)}</span>
              <b className="disp block text-titulo-3 leading-7 font-semibold">{x.nome}</b>
              <span className="block text-corpo-p leading-5 text-muted-foreground">{x.local}. {x.preco ? `R$ ${x.preco} por pessoa.` : "Grátis."}</span>
              <span className="mt-2.5 flex flex-wrap gap-1.5">
                {vao > 0 && <Marca tom="sucesso" icone="check_circle">{contar(vao, "pessoa vai", "pessoas vão")}</Marca>}
                {vagas <= 0 ? <Etiqueta tom="perigo">Lotado</Etiqueta> : <Etiqueta>{contar(vagas, "vaga", "vagas")}</Etiqueta>}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* O jogo diz quantos faltam, nunca quem já vai */
export function CartaoJogo({ j }: { j: Jogo }) {
  const { d } = useClube()
  const dentro = d.jogos.includes(j.id)
  const faltam = faltamNoJogo(j, d)
  return (
    <button type="button" className={cartao + " flex! flex-wrap items-center gap-3 p-3"} onClick={() => abrirFolha({ tipo: "clube", qual: "jogo", id: j.id })}>
      <img src={lugarDoEspaco(j.espaco)} alt="" draggable={false} className="size-24 flex-none rounded-medio object-cover" />
      <span className="min-w-0 flex-1 basis-40">
        <b className="block text-subtitulo leading-6 font-semibold">{j.nome}</b>
        <span className="block text-corpo-p leading-5 text-muted-foreground">{diaCurto(j.data)}, {hora(j.ini)}. {j.nivel}.</span>
        <span className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <Vagas cabem={j.cabem} vao={j.cabem - faltam} />
          <span className="text-corpo-p leading-5 font-semibold text-primary">{dentro ? "Você joga" : faltam ? (faltam === 1 ? "Falta 1" : `Faltam ${faltam}`) : "Completo"}</span>
        </span>
      </span>
    </button>
  )
}
function Jogos() {
  const { d, clube } = useClube()
  const lista = jogosDe(d, clube.id).filter((j) => !passou(j))
  return (
    <div className="grid gap-3 px-4">
      {lista.map((j) => <CartaoJogo key={j.id} j={j} />)}
      {!lista.length && <Estado ilustracao="busca" titulo="Nenhum jogo aberto" descricao="Reserve uma quadra e abra o jogo para outros sócios." />}
      <section className="rounded-folha bg-secondary p-4 text-secondary-foreground">
        <h2 className="text-corpo leading-6 font-semibold">Falta gente no seu time?</h2>
        <p className="mt-0.5 text-corpo-p leading-5">Reserve a quadra e abra o jogo. Os outros sócios veem o horário e quantos faltam, sem o seu nome.</p>
        <Botao className="mt-3" onClick={() => abrirClube("reservar")}>Reservar quadra</Botao>
      </section>
    </div>
  )
}

function Aulas() {
  const { d, clube } = useClube()
  const lista = turmasDe(clube.id)
  if (!lista.length) return <Estado ilustracao="busca" titulo="Nenhuma turma aberta" descricao="Quando o clube abrir uma, ela aparece aqui." />
  return (
    <div className="grid gap-4 px-4">
      {lista.map((t) => {
        const vagas = vagasDaTurma(t, d)
        const meus = d.inscricoes.filter((i) => i.turma === t.id)
        return (
          <article key={t.id} className="overflow-hidden rounded-folha bg-card">
            <img src={LUGAR_DA_TURMA[t.id]} alt="" draggable={false} className="block aspect-[16/9] w-full object-cover" />
            <div className="p-4">
              <h2 className="disp text-titulo-3 leading-7 font-semibold">{t.nome}</h2>
              <p className="text-corpo-p leading-5 text-muted-foreground">{t.dias}, {t.hora}. {t.publico}.</p>
              <p className="text-corpo-p leading-5 text-muted-foreground">{t.preco ? `R$ ${t.preco} por mês.` : "Grátis."}</p>
              {meus.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2.5">
                  {meus.map((i) => (
                    <Marca key={i.quem} tom={i.estado === "dentro" ? "sucesso" : "ceu"} icone={i.estado === "dentro" ? "check_circle" : "schedule"}>
                      {nomeDe(i.quem).split(" ")[0]}{i.estado === "espera" ? " na espera" : i.quem === "eu" ? " participa" : " inscrita"}
                    </Marca>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-3">
                <span className="mr-auto text-corpo-p text-muted-foreground">{vagas > 0 ? contar(vagas, "vaga", "vagas") : "Turma cheia, com lista de espera"}</span>
                <Botao variante={meus.length ? "tonal" : "principal"} onClick={() => abrirFolha({ tipo: "clube", qual: "turma", id: t.id })}>{meus.length ? "Ver inscrição" : "Inscrever"}</Botao>
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}

export function TelaAvisos() {
  const { d, clube } = useClube()
  const lista = avisosDe(d, clube.id)
  const novos = lista.filter((a) => !d.lidos.includes(a.id)).length
  const fotos: Record<string, string> = { piscina: LUGAR.piscina, luz: LUGAR.areia, convites: LUGAR.portaria }
  return (
    <Moldura titulo="Avisos do clube" descricao={novos ? contar(novos, "aviso novo", "avisos novos") : "Você já leu todos."}>
      <div className={blocoLista}>
        {lista.map((a) => (
          <Linha key={a.id} foto={fotos[a.id]} titulo={a.titulo} desc={diaCurto(a.data)} extra={d.lidos.includes(a.id) ? null : <Etiqueta tom="primaria">Novo</Etiqueta>} onClick={() => abrirFolha({ tipo: "clube", qual: "aviso", id: a.id })} />
        ))}
      </div>
    </Moldura>
  )
}
