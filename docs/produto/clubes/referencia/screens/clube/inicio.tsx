import * as React from "react"
import mapa from "@/assets/clube/mapa.webp"
import { Botao, BotaoIcone, Icon, contar } from "@/ds"
import { cn } from "@/lib/utils"
import { abrirClube, abrirFolha, voltar, type SecaoClube } from "@/app/store"
import { meusClubes } from "@/app/clube"
import {
  JOGAVEIS, abertoAgora, avisosDe, diaCurto, diaDe, espacoDe, eventosDe, faltamNoJogo, hojeE, hora, jogosDe, passou, periodo, piscinaAgora, proximoLivre, somaDias, vagasDoEvento, vale, vencido,
} from "@/data/clube"
import { LUGAR_DO_EVENTO, lugarDoEspaco, type NomeArte } from "./arte"
import { CartaoJogo } from "./programacao"
import { EtiquetaReserva, FaixaVinculo, Linha, Marca, MenuClube, Moldura, Objeto, SemClube, blocoLista, rolagem, useClube } from "./pecas"

const ATALHOS: [SecaoClube, string | undefined, NomeArte, string][] = [
  ["convidar", undefined, "convite", "Convidar"],
  ["cardapio", undefined, "churrasqueira", "Cardápio"],
  ["agenda", "jogos", "quadra", "Jogos"],
  ["agenda", "aulas", "boia", "Aulas"],
]
/* onde fica cada lugar na cena, em partes da largura e da altura */
const PINOS: Record<string, [number, number, string]> = {
  salao: [21, 37, "Salão"],
  quadra: [61, 33, "Quadra"],
  areia: [83, 58, "Areia"],
  bosque: [62.5, 74, "Churrasqueira"],
}
function Pino({ x, y, nome, estado, livre, onClick }: { x: number; y: number; nome: string; estado: string; livre: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} style={{ left: x + "%", top: y + "%" }} className="toque absolute flex min-h-11 -translate-x-1/2 -translate-y-full flex-col items-center justify-end outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
      <span className="rounded-medio bg-background px-2.5 py-1 text-left whitespace-nowrap shadow-elevacao-2">
        <b className="block text-corpo-p leading-4 font-semibold">{nome}</b>
        <span className={cn("block text-legenda leading-4 font-medium", livre ? "text-ok" : "text-muted-foreground")}>{estado}</span>
      </span>
      <span className="-mt-1.5 size-3 rotate-45 rounded-[2px] bg-background" aria-hidden="true" />
    </button>
  )
}
/* A cena do clube: desliza para os lados e mostra o que está livre em cada lugar */
function Cena() {
  const { d, clube } = useClube()
  const caixa = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    const el = caixa.current
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) * 0.5
  }, [])
  return (
    <div ref={caixa} role="group" aria-label="Lugares do clube" className="sem-barra h-[min(22rem,42cqh)] overflow-x-auto overflow-y-hidden overscroll-x-contain">
      <div className="relative h-full w-max">
        <img src={mapa} alt="Vista do clube, com salão, piscina, quadras e churrasqueira" width={2211} height={816} draggable={false} className="block h-full w-auto max-w-none" />
        {clube.id === "lago" && <Pino x={36} y={72} nome="Piscina" estado={piscinaAgora()} livre={piscinaAgora().startsWith("aberta")} onClick={() => abrirFolha({ tipo: "clube", qual: "aviso", id: "piscina" })} />}
        {clube.espacos.filter((id) => PINOS[id]).map((id) => {
          const [x, y, nome] = PINOS[id]
          const h = proximoLivre(d, clube.id, id)
          const hoje = h?.data === hojeE()
          return <Pino key={id} x={x} y={y} nome={nome} estado={!h ? "sem horário" : hoje ? `livre às ${hora(h.ini)}` : h.data === somaDias(hojeE(), 1) ? `amanhã, ${hora(h.ini)}` : `${diaCurto(h.data).split(",")[0].toLowerCase()}, ${hora(h.ini)}`} livre={!!hoje} onClick={() => abrirClube("espaco", id)} />
        })}
      </div>
    </div>
  )
}
const faltam = (k: string) => {
  const n = Math.round((diaDe(k).getTime() - diaDe(hojeE()).getTime()) / 864e5)
  return n === 0 ? "É hoje" : n === 1 ? "É amanhã" : `Faltam ${n} dias`
}
function Titulo({ children, acao, onAcao }: { children: string; acao?: string; onAcao?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between px-4 pt-8 pb-2">
      <h2 className="disp text-titulo-3 leading-7 font-semibold">{children}</h2>
      {acao && <Botao variante="texto" className="-mr-3" onClick={onAcao}>{acao}</Botao>}
    </div>
  )
}

export function TelaInicio() {
  const { e, v, d, clube, pode } = useClube()
  const hoje = hojeE()
  const proximos = [
    ...d.reservas.filter((r) => vale(r) && !passou(r)).map((r) => ({
      id: r.id, data: r.data, ini: r.ini, fim: r.fim, titulo: espacoDe(r.espaco).nome, foto: lugarDoEspaco(r.espaco), extra: <EtiquetaReserva r={r} />,
      convidar: () => abrirFolha({ tipo: "clube", qual: "convidar", id: "r:" + r.id }), abrir: () => abrirFolha({ tipo: "clube", qual: "reserva", id: r.id }),
    })),
    ...eventosDe(d, clube.id).filter((x) => d.presencas[x.id]?.length && !passou(x)).map((x) => ({
      id: x.id, data: x.data, ini: x.ini, fim: x.fim, titulo: x.nome, foto: LUGAR_DO_EVENTO[x.id], extra: <Marca tom="sucesso" icone="check_circle">{contar(d.presencas[x.id].length, "pessoa vai", "pessoas vão")}</Marca>,
      convidar: () => abrirFolha({ tipo: "clube", qual: "convidar", id: "e:" + x.id }), abrir: () => abrirFolha({ tipo: "clube", qual: "evento", id: x.id }),
    })),
    ...jogosDe(d, clube.id).filter((j) => d.jogos.includes(j.id) && !passou(j)).map((j) => ({
      id: j.id, data: j.data, ini: j.ini, fim: j.fim, titulo: j.nome, foto: lugarDoEspaco(j.espaco), extra: <Marca tom="sucesso" icone="check_circle">Você joga</Marca>,
      convidar: undefined, abrir: () => abrirFolha({ tipo: "clube", qual: "jogo", id: j.id }),
    })),
  ].sort((a, b) => (a.data + a.ini).localeCompare(b.data + b.ini))
  if (e.erro || !v) return <Moldura titulo={clube.nome}><SemClube /></Moldura>
  const varios = meusClubes(e).length > 1
  const novos = avisosDe(d, clube.id).filter((a) => !d.lidos.includes(a.id))
  const primeiro = proximos[0]
  const evento = eventosDe(d, clube.id).find((x) => !passou(x) && !d.presencas[x.id]?.length && vagasDoEvento(x, d) > 0)
  const jogos = jogosDe(d, clube.id).filter((j) => !passou(j) && !d.jogos.includes(j.id) && faltamNoJogo(j, d) > 0)
  const pedido = d.pedidos.find((p) => p.estado === "pronto" && !d.lidos.includes(p.id))
  return (
    <div className="absolute inset-0 flex flex-col bg-background">
      <div className={cn(rolagem, "pb-10")}>
        <Cena />
        <div className="relative -mt-7 rounded-t-folha bg-background pt-1">
          <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-4">
            <div className="min-w-0 flex-1 basis-48">
              <h1 className="disp text-titulo-1 leading-9 font-bold text-balance">{clube.nome}</h1>
              <p className="text-corpo-p leading-5 text-muted-foreground">{abertoAgora()}{vencido(v) ? "" : `. ${clube.cidade}`}</p>
            </div>
            {varios && <Botao variante="tonal" onClick={() => abrirFolha({ tipo: "clube", qual: "escolher" })}>Trocar</Botao>}
          </header>
          <div className="pt-4 empty:hidden"><FaixaVinculo v={v} /></div>

          {pedido && (
            <button type="button" onClick={() => abrirFolha({ tipo: "clube", qual: "pedido", id: pedido.id })} className="toque mx-4 mt-4 flex w-[calc(100%-2rem)] items-center gap-3 rounded-folha bg-noite px-4 py-3 text-left text-noite-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
              <Icon name="restaurant" fill />
              <span className="min-w-0 flex-1 text-corpo leading-6"><b className="font-semibold">Seu pedido está pronto.</b> Retire no balcão, número {pedido.numero}.</span>
              <Icon name="chevron_right" />
            </button>
          )}

          <h2 className="sr-only">Próximo no clube</h2>
          {primeiro ? (
            <article className="mx-4 mt-5 overflow-hidden rounded-folha bg-primary text-primary-foreground">
              <button type="button" onClick={primeiro.abrir} className="toque block w-full text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-inset">
                <span className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 pt-4">
                  <span className="min-w-0 flex-1 basis-28">
                    <span className="block text-corpo-p leading-5 font-medium opacity-85">{faltam(primeiro.data)}</span>
                    <b className="disp block text-titulo-3 leading-7 font-bold [overflow-wrap:anywhere]">{primeiro.titulo}</b>
                    <span className="block text-corpo leading-6">{diaCurto(primeiro.data)}, {periodo(primeiro.ini, primeiro.fim)}</span>
                    <span className="mt-2 flex">{primeiro.extra}</span>
                  </span>
                  <img src={primeiro.foto} alt="" draggable={false} className="size-28 flex-none rounded-grande object-cover" />
                </span>
              </button>
              <div className="flex flex-wrap gap-2 p-4">
                {primeiro.convidar && pode && <Botao variante="contorno" icone="group_add" className="flex-1 basis-36" onClick={primeiro.convidar}>Convidar</Botao>}
                <Botao variante="tonal" className="flex-1 basis-36" onClick={primeiro.abrir}>Ver detalhes</Botao>
              </div>
            </article>
          ) : (
            pode && <Sugestao />
          )}
          {proximos.length > 1 && (
            <div className={blocoLista + " mt-3"}>
              {proximos.slice(1, 3).map((x) => <Linha key={x.id} data={x.data} titulo={x.titulo} desc={`${diaCurto(x.data)}, ${periodo(x.ini, x.fim)}`} onClick={x.abrir} />)}
              {proximos.length > 3 && <Botao variante="texto" cheio onClick={() => abrirClube("reservas")}>Ver tudo o que está marcado</Botao>}
            </div>
          )}

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(4.5rem,40%),1fr))] gap-x-2.5 gap-y-4 px-4 pt-6">
            {ATALHOS.map(([id, alvo, arte, nome]) => (
              <button key={nome} type="button" onClick={() => abrirClube(id, alvo)} className="toque flex min-w-0 flex-col items-center rounded-folha text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
                <Objeto arte={arte} className="aspect-square w-full rounded-folha" />
                <span className="mt-2 max-w-full text-corpo-p leading-5 font-semibold [overflow-wrap:anywhere]">{nome}</span>
              </button>
            ))}
          </div>

          <Titulo acao="Ver todos" onAcao={() => abrirClube("reservar")}>Reserve um espaço</Titulo>
          <div className="sem-barra flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4">
            {clube.espacos.map(espacoDe).map((x) => {
              const h = proximoLivre(d, clube.id, x.id)
              return (
                <button key={x.id} type="button" onClick={() => abrirClube("espaco", x.id)} className="toque w-[min(15rem,82%)] flex-none snap-start rounded-folha text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                  <img src={lugarDoEspaco(x.id)} alt="" draggable={false} className="block aspect-[4/3] w-full rounded-folha object-cover" />
                  <b className="block px-1 pt-2 text-corpo leading-6 font-semibold [overflow-wrap:anywhere]">{x.nome}</b>
                  <span className="block px-1 text-corpo-p leading-5 text-muted-foreground">{h ? `Livre ${h.data === hoje ? "hoje" : h.data === somaDias(hoje, 1) ? "amanhã" : diaCurto(h.data).toLowerCase()}, às ${hora(h.ini)}` : "Sem horário neste mês"}</span>
                </button>
              )
            })}
          </div>

          {jogos.length > 0 && clube.espacos.some((x) => JOGAVEIS.includes(x)) && (
            <>
              <Titulo acao="Ver todos" onAcao={() => abrirClube("agenda", "jogos")}>Falta gente para jogar</Titulo>
              <div className="grid gap-3 px-4">{jogos.slice(0, 2).map((j) => <CartaoJogo key={j.id} j={j} />)}</div>
            </>
          )}

          {evento && (
            <>
              <Titulo acao="Ver agenda" onAcao={() => abrirClube("agenda", "eventos")}>Vem aí</Titulo>
              <button type="button" onClick={() => abrirFolha({ tipo: "clube", qual: "evento", id: evento.id })} className="toque mx-4 block w-[calc(100%-2rem)] overflow-hidden rounded-folha bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                <img src={LUGAR_DO_EVENTO[evento.id]} alt="" draggable={false} className="block aspect-[16/9] w-full object-cover" />
                <span className="block p-4">
                  <span className="block text-corpo-p leading-5 font-semibold text-primary">{diaCurto(evento.data)}, {hora(evento.ini)}</span>
                  <b className="disp block text-titulo-3 leading-7 font-semibold">{evento.nome}</b>
                  <span className="mt-0.5 block text-corpo-p leading-5 text-muted-foreground">{evento.descricao}</span>
                </span>
              </button>
            </>
          )}
          {novos.length > 0 && (
            <>
              <Titulo acao="Ver avisos" onAcao={() => abrirClube("avisos")}>{contar(novos.length, "aviso novo", "avisos novos")}</Titulo>
              <div className={blocoLista}>
                {novos.slice(0, 2).map((a) => <Linha key={a.id} icone={a.importante ? "warning" : "campaign"} titulo={a.titulo} desc={diaCurto(a.data)} onClick={() => abrirFolha({ tipo: "clube", qual: "aviso", id: a.id })} />)}
              </div>
            </>
          )}
        </div>
      </div>
      <BotaoIcone variante="vidro" icone="arrow_back" rotulo="Voltar" onClick={voltar} className="absolute top-2 left-2 z-20" />
      <MenuClube atual="inicio" />
    </div>
  )
}
/* sem nada marcado, o clube oferece o horário livre mais próximo */
function Sugestao() {
  const { d, clube } = useClube()
  const op = clube.espacos.map((id) => ({ id, h: proximoLivre(d, clube.id, id) })).filter((x) => x.h).sort((a, b) => (a.h!.data + a.h!.ini).localeCompare(b.h!.data + b.h!.ini))[0]
  if (!op?.h) return null
  const h = op.h
  return (
    <article className="mx-4 mt-5 overflow-hidden rounded-folha bg-primary text-primary-foreground">
      <img src={lugarDoEspaco(op.id)} alt="" draggable={false} className="block h-36 w-full object-cover" />
      <div className="p-4">
        <p className="text-corpo-p leading-5 font-medium opacity-85">Nada marcado. Que tal este horário?</p>
        <p className="disp text-titulo-2 leading-8 font-bold">{espacoDe(op.id).nome}</p>
        <p className="text-corpo leading-6">{diaCurto(h.data)}, {periodo(h.ini, h.fim)}</p>
        <Botao variante="contorno" cheio className="mt-4" onClick={() => abrirClube("espaco", `${op.id}/${h.data}/${h.ini}`)}>Reservar</Botao>
      </div>
    </article>
  )
}
