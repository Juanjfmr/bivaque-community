import * as React from "react"
import { Botao, BotaoIcone, Estado, Etiqueta, Progresso, Segmentado, contar } from "@/ds"
import { cn } from "@/lib/utils"
import { vibrar } from "@/lib/toque"
import { abrirClube, abrirFolha } from "@/app/store"
import { REGRAS, categoriaDe, diaCurto, diaDe, diaLongo, espacoDe, hojeE, hora, horariosDe, nomeDoMes, passou, periodo, proximoLivre, restam, somaDias, usados, vale, type Horario } from "@/data/clube"
import { EtiquetaReserva, FaixaVinculo, Linha, Moldura, MolduraLugar, blocoLista, tituloParte, useClube } from "./pecas"
import { LUGAR, lugarDoEspaco } from "./arte"

const PARTES: [string, (h: Horario) => boolean][] = [
  ["Manhã", (h) => h.ini < "12:00"],
  ["Tarde", (h) => h.ini >= "12:00" && h.ini < "18:00"],
  ["Noite", (h) => h.ini >= "18:00"],
]
const quandoLivre = (k: string) => (k === hojeE() ? "hoje" : k === somaDias(hojeE(), 1) ? "amanhã" : diaCurto(k).toLowerCase())

/* os espaços do clube, cada um com o próximo horário livre */
export function TelaReservar() {
  const { v, d, clube, pode } = useClube()
  const marcadas = d.reservas.filter((r) => vale(r) && !passou(r)).length
  return (
    <Moldura titulo="Reservar" aba="reservar">
      {v && !pode && <div className="pt-1 pb-4"><FaixaVinculo v={v} /></div>}
      <div className={blocoLista + " mt-1 mb-4"}>
        <Linha icone="calendar_month" titulo="Minhas reservas" desc={marcadas ? contar(marcadas, "marcada", "marcadas") : "Nenhuma marcada"} onClick={() => abrirClube("reservas")} />
      </div>
      <div className="grid gap-5 px-4">
        {clube.espacos.map(espacoDe).map((x) => {
          const h = proximoLivre(d, clube.id, x.id)
          return (
            <button key={x.id} type="button" onClick={() => abrirClube("espaco", x.id)} className="toque block w-full rounded-folha text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
              <img src={lugarDoEspaco(x.id)} alt="" draggable={false} className="block aspect-[16/10] w-full rounded-folha object-cover" />
              <span className="flex flex-wrap items-start gap-x-3 gap-y-1.5 px-1 pt-2.5">
                <span className="min-w-0 flex-1 basis-40">
                  <b className="disp block text-titulo-3 leading-7 font-semibold">{x.nome}</b>
                  <span className="block text-corpo-p leading-5 text-muted-foreground">{x.nota} Até {x.cabem} pessoas.</span>
                </span>
                {h && <Etiqueta tom="sucesso" className="mt-0.5 h-auto min-h-6 whitespace-normal">Livre {quandoLivre(h.data)}, {hora(h.ini)}</Etiqueta>}
              </span>
            </button>
          )
        })}
      </div>
    </Moldura>
  )
}

/* dia, horário e pessoas de um espaço; o rodapé resume e leva à revisão.
   alvo: "quadra" ou "quadra/2026-12-24/17:00", quando o horário já vem escolhido */
export function TelaEspaco({ alvo = "" }: { alvo?: string }) {
  const { v, d, clube, pode } = useClube()
  const [espaco, dia, horaVinda] = alvo.split("/")
  const x = espacoDe(espaco)
  const [data, setData] = React.useState(() => dia || proximoLivre(d, clube.id, espaco)?.data || hojeE())
  const [ini, setIni] = React.useState(horaVinda || "")
  const [horas, setHoras] = React.useState(1)
  const [pessoas, setPessoas] = React.useState(4)
  /* um dia com todos os horários tomados aparece riscado na faixa */
  const dias = React.useMemo(() => Array.from({ length: REGRAS.diasAntes + 1 }, (_, i) => somaDias(hojeE(), i)).map((k) => ({ k, cheio: !horariosDe(d, clube.id, espaco, k).some((h) => h.estado === "livre") })), [d, clube.id, espaco])
  const faixa = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const el = faixa.current?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (el && faixa.current) faixa.current.scrollTo({ left: el.offsetLeft - 64 })
  }, [data])
  const horarios = horariosDe(d, clube.id, espaco, data)
  const livres = horarios.filter((h) => h.estado === "livre")
  const i = horarios.findIndex((h) => h.ini === ini && h.estado === "livre")
  const seguinte = i >= 0 && !x.faixas && horarios[i + 1]?.estado === "livre" ? horarios[i + 1] : undefined
  const fim = i < 0 ? "" : horas === 2 && seguinte ? seguinte.fim : horarios[i].fim
  const depois = livres.length ? undefined : proximoLivre(d, clube.id, espaco, somaDias(data, 1))
  const quantas = Math.min(pessoas, x.cabem)
  const rodape = !pode ? (
    v?.pedido ? (
      <p className="text-center text-corpo-p leading-5 text-muted-foreground">Quando o clube aprovar a renovação, você volta a reservar.</p>
    ) : (
      <Botao cheio tamanho="g" onClick={() => abrirFolha({ tipo: "clube", qual: "renovar" })}>Renovar para reservar</Botao>
    )
  ) : (
    <>
      <p className="pb-2 text-corpo-p leading-5 text-muted-foreground" aria-live="polite">
        {fim ? `${diaCurto(data)}, ${periodo(ini, fim)}, ${contar(quantas, "pessoa", "pessoas")}` : "Escolha um horário livre para continuar."}
      </p>
      <Botao cheio tamanho="g" disabled={!fim} onClick={() => fim && abrirFolha({ tipo: "clube", qual: "revisar", nova: { espaco, data, ini, fim, pessoas: quantas } })}>
        Revisar reserva
      </Botao>
    </>
  )
  const irPara = (k: string, h = "") => {
    vibrar(8)
    setData(k)
    setIni(h)
    setHoras(1)
  }
  return (
    <MolduraLugar foto={lugarDoEspaco(espaco)} titulo={x.nome} descricao={`${x.nota} Até ${x.cabem} pessoas.${x.aprova ? " O clube confirma cada reserva." : ""}`} rodape={rodape}>
      {v && !pode && <div className="pt-2"><FaixaVinculo v={v} /></div>}
      <h2 className={cn(tituloParte, "pt-4")}>Dia</h2>
      <div ref={faixa} role="radiogroup" aria-label="Dia" className="sem-barra relative flex scroll-px-4 gap-2 overflow-x-auto px-4 pb-1">
        {dias.map(({ k, cheio }) => {
          const on = k === data
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={diaLongo(k) + (cheio ? ", sem horário livre" : "")}
              onClick={() => irPara(k)}
              className={cn("toque flex min-h-18 min-w-14 flex-none flex-col items-center justify-center rounded-grande px-2 py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40", on ? "bg-primary text-primary-foreground" : cheio ? "text-muted-foreground shadow-[inset_0_0_0_1px_var(--linha)]" : "bg-card")}
            >
              <span className={cn("text-legenda", !on && "text-muted-foreground")}>{k === hojeE() ? "hoje" : diaDe(k).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</span>
              <b className={cn("disp num text-titulo-3 leading-7 font-bold", cheio && "font-medium line-through")}>{diaDe(k).getDate()}</b>
            </button>
          )
        })}
      </div>
      <h2 className={cn(tituloParte, "pb-0")}>Horário</h2>
      <p className="px-4 pb-2 text-corpo-p leading-5 text-muted-foreground" aria-live="polite">
        {diaLongo(data)}. {horarios.length ? (livres.length ? contar(livres.length, "horário livre", "horários livres") : "Tudo ocupado neste dia") : "Os horários de hoje já passaram"}.
      </p>
      {depois && (
        <div className="px-4 pb-4">
          <Botao variante="tonal" onClick={() => irPara(depois.data, depois.ini)}>Ir para {diaCurto(depois.data).toLowerCase()}, às {hora(depois.ini)}</Botao>
        </div>
      )}
      <div role="radiogroup" aria-label="Horário" className="grid gap-4 px-4">
        {PARTES.map(([nome, filtro]) => {
          const hs = horarios.filter(filtro)
          if (!hs.length) return null
          return (
            <div key={nome}>
              {!x.faixas && <h3 className="pb-1.5 text-corpo-p font-semibold text-muted-foreground">{nome}</h3>}
              <div className={cn("grid gap-2", x.faixas ? "" : "grid-cols-[repeat(auto-fill,minmax(min(4.75rem,100%),1fr))]")}>
                {hs.map((h) => {
                  const on = !!fim && h.ini >= ini && h.fim <= fim
                  return (
                    <button
                      key={h.ini}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={`${periodo(h.ini, h.fim)}, ${h.estado === "livre" ? "livre" : h.estado === "seu" ? "sua reserva" : "ocupado"}`}
                      disabled={h.estado !== "livre"}
                      onClick={() => {
                        vibrar(8)
                        setIni(h.ini)
                        setHoras(1)
                      }}
                      className={cn(
                        "toque flex min-h-12 flex-col items-center justify-center rounded-medio px-1 py-1.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
                        on ? "bg-primary text-primary-foreground" : h.estado === "livre" ? "bg-card" : h.estado === "seu" ? "bg-secondary text-secondary-foreground" : "text-muted-foreground shadow-[inset_0_0_0_1px_var(--linha)]"
                      )}
                    >
                      <b className={cn("num text-corpo leading-6", h.estado === "ocupado" ? "font-medium line-through" : "font-semibold")}>{x.faixas ? periodo(h.ini, h.fim) : hora(h.ini)}</b>
                      {h.estado === "seu" && <span className="text-legenda">Sua</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      {seguinte && (
        <>
          <h2 className={tituloParte}>Por quanto tempo?</h2>
          <Segmentado id="clube-horas" rotulo="Por quanto tempo" className="mx-4" ops={[["1", "1 hora"], ["2", "2 horas"]]} valor={String(horas)} onChange={(n) => setHoras(Number(n))} />
        </>
      )}
      <h2 className={tituloParte}>Quantas pessoas?</h2>
      <div className="mx-4 flex items-center gap-2 rounded-folha bg-card p-3">
        <span className="min-w-0 flex-1 pl-1">
          <b className="num block text-corpo leading-6 font-semibold" aria-live="polite">{contar(quantas, "pessoa", "pessoas")}</b>
          <span className="block text-corpo-p leading-5 text-muted-foreground">Contando você. Cabem até {x.cabem}.</span>
        </span>
        <BotaoIcone variante="tonal" icone="remove" rotulo="Menos uma pessoa" disabled={quantas <= 1} onClick={() => setPessoas(quantas - 1)} />
        <BotaoIcone variante="tonal" icone="add" rotulo="Mais uma pessoa" disabled={quantas >= x.cabem} onClick={() => setPessoas(quantas + 1)} />
      </div>
    </MolduraLugar>
  )
}

export function TelaReservas() {
  const { d } = useClube()
  const [aba, setAba] = React.useState("proximas")
  const ordem = (a: { data: string; ini: string }, b: { data: string; ini: string }) => (a.data + a.ini).localeCompare(b.data + b.ini)
  const lista = aba === "proximas" ? d.reservas.filter((r) => vale(r) && !passou(r)).sort(ordem) : d.reservas.filter((r) => !vale(r) || passou(r)).sort((a, b) => ordem(b, a))
  return (
    <Moldura titulo="Minhas reservas" rodape={<Botao cheio tamanho="g" icone="add" onClick={() => abrirClube("reservar")}>Nova reserva</Botao>}>
      <Segmentado id="clube-reservas" rotulo="Quais reservas" className="mx-4 mt-2 mb-4" ops={[["proximas", "Próximas"], ["passadas", "Passadas"]]} valor={aba} onChange={setAba} />
      {lista.length ? (
        <div className={blocoLista}>
          {lista.map((r) => (
            <Linha key={r.id} foto={lugarDoEspaco(r.espaco)} titulo={espacoDe(r.espaco).nome} desc={`${diaCurto(r.data)}, ${periodo(r.ini, r.fim)}`} extra={passou(r) && vale(r) ? null : <EtiquetaReserva r={r} />} onClick={() => abrirFolha({ tipo: "clube", qual: "reserva", id: r.id })} />
          ))}
        </div>
      ) : (
        <Estado ilustracao="festas" titulo={aba === "proximas" ? "Nenhuma reserva marcada" : "Nada por aqui ainda"} descricao={aba === "proximas" ? "Escolha um espaço e veja os horários livres." : "As reservas que passaram ou foram canceladas ficam aqui."} />
      )}
    </Moldura>
  )
}

export function TelaConvidar() {
  const { v, d, pode } = useClube()
  const hoje = hojeE()
  const total = categoriaDe(v?.categoria || "").convites
  const usou = usados(d, hoje)
  const sobra = v ? restam(d, v, hoje) : 0
  const ativos = d.convites.filter((c) => c.estado === "ativo" && !passou(c)).sort((a, b) => a.data.localeCompare(b.data))
  const outros = d.convites.filter((c) => c.estado !== "ativo" || passou(c)).reverse()
  return (
    <MolduraLugar
      foto={LUGAR.portaria}
      titulo="Convidar"
      descricao="Seu convidado mostra o código do celular na entrada do clube."
      rodape={
        pode ? (
          <Botao cheio tamanho="g" icone="add" onClick={() => abrirFolha({ tipo: "clube", qual: "convidar" })}>Novo convite</Botao>
        ) : v?.pedido ? (
          <p className="text-center text-corpo-p leading-5 text-muted-foreground">Quando o clube aprovar a renovação, você volta a convidar.</p>
        ) : (
          <Botao cheio tamanho="g" onClick={() => abrirFolha({ tipo: "clube", qual: "renovar" })}>Renovar para convidar</Botao>
        )
      }
    >
      <section aria-label="Convites do mês" className="mx-4 mt-2 rounded-folha bg-card p-4">
        <p className="text-corpo leading-6 font-semibold">{sobra ? `${contar(sobra, "convite disponível", "convites disponíveis")} em ${nomeDoMes(hoje)}` : `Seus convites de ${nomeDoMes(hoje)} acabaram`}</p>
        <Progresso valor={(usou / total) * 100} rotulo={`${usou} de ${total} convites usados`} className="mt-3 mb-2" />
        <p className="text-corpo-p leading-5 text-muted-foreground">
          {usou} de {total} usados. {sobra ? "A conta recomeça todo mês." : "Você ainda pode convidar para o mês que vem, ou cancelar um convite."}
        </p>
      </section>
      <h2 className={tituloParte}>Próximos</h2>
      {ativos.length ? (
        <div className={blocoLista}>
          {ativos.map((c) => (
            <Linha key={c.id} data={c.data} titulo={c.nome} desc={diaCurto(c.data)} onClick={() => abrirFolha({ tipo: "clube", qual: "convite", id: c.id })} />
          ))}
        </div>
      ) : (
        <p className="px-4 text-corpo leading-6 text-muted-foreground">Quem você convidar aparece aqui, com o código para enviar.</p>
      )}
      {outros.length > 0 && (
        <>
          <h2 className={tituloParte}>Anteriores</h2>
          <div className={blocoLista}>
            {outros.map((c) => (
              <Linha key={c.id} data={c.data} titulo={c.nome} desc={diaCurto(c.data)} extra={c.estado === "cancelado" ? <Etiqueta>Cancelado</Etiqueta> : null} onClick={() => abrirFolha({ tipo: "clube", qual: "convite", id: c.id })} />
            ))}
          </div>
        </>
      )}
    </MolduraLugar>
  )
}
