import * as React from "react"
import cartao from "@/assets/vila/cartao.webp"
import mapa from "@/assets/vila/mapa.webp"
import { Botao, BotaoIcone, Confirmacao, Icon, LinhaAjuste, Progresso, contar, toast } from "@/ds"
import { cn } from "@/lib/utils"
import { abrirFolha, abrirVila, nivel, useEstado, voltar, type SecaoVila } from "@/app/store"
import { moraNaVila, responderPortaria } from "@/app/vila"
import { diaCurto, diaDe, hojeE, hora, passou, periodo, somaDias } from "@/data/clube"
import { ESPACOS_VILA, TIPOS, VILA, aberta, avisosDaVila, entraHoje, espacoDaVila, livreEm, visitaVale, votacoesDe, votosDe } from "@/data/vila-morador"
import { Linha, NaoCarregou, blocoLista, rolagem } from "@/screens/clube/pecas"
import { FOTO, MenuVila, Moldura, OBJ, OBJ_DA_VISITA, Objeto, mora, useVila } from "./pecas"

/* Etiqueta presa a um lugar da maquete; x e y em partes da largura e da altura */
function Pino({ x, y, nome, estado, vivo, onClick }: { x: number; y: number; nome: string; estado: string; vivo?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} style={{ left: x + "%", top: y + "%" }} className="toque absolute flex min-h-11 -translate-x-1/2 -translate-y-full flex-col items-center justify-end outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
      <span className="rounded-medio bg-background px-2.5 py-1 text-left whitespace-nowrap shadow-elevacao-2">
        <b className="block text-corpo-p leading-4 font-semibold">{nome}</b>
        <span className={cn("block text-legenda leading-4 font-medium", vivo ? "text-ok" : "text-muted-foreground")}>{estado}</span>
      </span>
      <span className="-mt-1.5 size-3 rotate-45 rounded-[2px] bg-background" aria-hidden="true" />
    </button>
  )
}
/* A maquete da vila: desliza para os lados e mostra o que acontece em cada lugar */
const PINOS: ["salao" | "quadra", number, number, string][] = [["quadra", 67, 25, "Quadra"], ["salao", 27, 41, "Salão"]]
function Cena() {
  const { v } = useVila()
  const caixa = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    const el = caixa.current
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  }, [])
  const hoje = hojeE()
  const vem = v.visitas.filter((x) => visitaVale(x) && x.data === hoje).length
  return (
    <div ref={caixa} role="group" aria-label="Lugares da vila" className="sem-barra h-[46cqh] overflow-x-auto overflow-y-hidden overscroll-x-contain bg-cena">
      <div className="relative aspect-[1530/1362] w-[max(100%,calc(46cqh*1.1233))]">
        <img src={mapa} alt="Vista da vila, com a portaria, as casas, a praça, o salão e a quadra" draggable={false} className="block size-full" />
        {PINOS.map(([id, x, y, nome]) => {
          const h = livreEm(v, id)
          return <Pino key={id} x={x} y={y} nome={nome} vivo={h?.data === hoje} estado={!h ? "sem horário" : h.data === hoje ? `livre às ${hora(h.ini)}` : h.data === somaDias(hoje, 1) ? `amanhã, ${hora(h.ini)}` : `${diaCurto(h.data).split(",")[0].toLowerCase()}, ${hora(h.ini)}`} onClick={() => abrirVila("espaco", id)} />
        })}
        <Pino x={20} y={75} nome="Portaria" vivo={!!v.chegada || vem > 0} estado={v.chegada ? "alguém chegou" : vem ? contar(vem, "visita hoje", "visitas hoje") : "ninguém hoje"} onClick={() => abrirVila("visitas")} />
        <Pino x={80} y={68} nome="Sua casa" estado={`número ${v.casa}`} onClick={() => abrirVila("casa")} />
      </div>
    </div>
  )
}
function Titulo({ children, acao, onAcao }: { children: string; acao?: string; onAcao?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between px-4 pt-8 pb-2">
      <h2 className="disp text-titulo-3 leading-7 font-semibold">{children}</h2>
      {acao && <Botao variante="texto" className="-mr-3" onClick={onAcao}>{acao}</Botao>}
    </div>
  )
}
/* Alguém parado na portaria: é o que mais importa, vem antes de tudo */
export function NaPortaria({ className }: { className?: string }) {
  const { v } = useVila()
  const [recusando, recusar] = React.useState(false)
  const c = v.chegada
  if (!c) return null
  const responder = (deixa: boolean) => {
    const erro = responderPortaria(deixa)
    if (erro) toast.error(erro)
  }
  return (
    <section aria-label="Na portaria agora" className={cn("mx-4 overflow-hidden rounded-folha bg-primary text-primary-foreground", className)}>
      <div className="p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1 basis-36">
            <p className="text-corpo-p leading-5 font-medium opacity-85" role="status">Na portaria agora</p>
            <p className="disp text-titulo-3 leading-7 font-bold [overflow-wrap:anywhere]">{c.nome}</p>
            <p className="text-corpo leading-6">{c.detalhe}</p>
          </div>
          <img src={FOTO.portaria} alt="" draggable={false} className="size-24 flex-none rounded-grande object-cover" />
        </div>
        <div className="flex flex-wrap gap-2 pt-4">
          <Botao variante="contorno" className="flex-1 basis-28" onClick={() => recusar(true)}>Recusar</Botao>
          <Botao variante="ceu" icone="check" className="flex-1 basis-40" onClick={() => responder(true)}>Liberar entrada</Botao>
        </div>
      </div>
      <Confirmacao aberta={recusando} alterar={recusar} titulo={`Recusar ${c.nome}?`} detalhe="A portaria avisa que não pode entrar." aceitar="Recusar" manter="Voltar" executar={() => responder(false)} />
    </section>
  )
}
/* sem ninguém na portaria, mostra quem vem; sem ninguém marcado, convida a liberar */
function Proximo() {
  const { v } = useVila()
  const x = v.visitas.filter(visitaVale).sort((a, b) => (a.data + (a.ini || "")).localeCompare(b.data + (b.ini || "")))[0]
  return (
    <article className="mx-4 overflow-hidden rounded-folha bg-primary p-4 text-primary-foreground">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-28">
          <p className="text-corpo-p leading-5 font-medium opacity-85">{x ? `${diaCurto(x.data)}${x.ini ? `, ${periodo(x.ini, x.fim!)}` : ""}` : "Vai receber alguém?"}</p>
          <p className="disp text-titulo-3 leading-7 font-bold [overflow-wrap:anywhere]">{x ? x.nome : "Libere a entrada antes"}</p>
          <p className="text-corpo leading-6">{x ? `${TIPOS[x.tipo].nome} liberada`.replace("Serviço liberada", "Serviço liberado") : "A pessoa mostra um código e entra sem esperar."}</p>
        </div>
        <img src={x ? OBJ_DA_VISITA[x.tipo] : FOTO.portaria} alt="" draggable={false} className="size-28 flex-none rounded-grande object-cover" />
      </div>
      <div className="flex flex-wrap gap-2 pt-4">
        {x && <Botao variante="contorno" className="flex-1 basis-32" onClick={() => abrirFolha({ tipo: "vila", qual: "visita", id: x.id })}>Ver código</Botao>}
        <Botao variante="ceu" icone="add" className="flex-1 basis-36" onClick={() => abrirFolha({ tipo: "vila", qual: "liberar" })}>{x ? "Liberar outra" : "Liberar entrada"}</Botao>
      </div>
    </article>
  )
}
const faltam = (k: string) => {
  const n = Math.round((diaDe(k).getTime() - diaDe(hojeE()).getTime()) / 864e5)
  return n === 0 ? "Termina hoje" : n === 1 ? "Termina amanhã" : `Faltam ${n} dias`
}

export function TelaInicio() {
  const { e, v } = useVila()
  if (e.erro || !mora(v)) return <Moldura titulo={VILA.nome}><NaoCarregou /></Moldura>
  const pacotes = v.encomendas.filter((x) => x.estado === "esperando")
  const votacao = votacoesDe(v).find((x) => aberta(x))
  const votou = votacao && v.votos[votacao.id]
  const avisos = avisosDaVila(v)
  const hoje = hojeE()
  const reserva = v.reservas.filter((r) => r.estado !== "cancelada" && !passou(r)).sort((a, b) => (a.data + a.ini).localeCompare(b.data + b.ini))[0]
  const deCasa = v.frequentes.filter((f) => entraHoje(f))
  const ATALHOS: [string, string, () => void][] = [
    [OBJ_DA_VISITA.visita, "Liberar visita", () => abrirFolha({ tipo: "vila", qual: "liberar" })],
    [OBJ.churrasqueira, "Reservar espaço", () => abrirVila("reservar")],
    [OBJ.conserto, "Pedir conserto", () => abrirFolha({ tipo: "vila", qual: "pedir", id: "Conserto na casa" })],
    [OBJ.chave, "Quem entra sempre", () => abrirVila("visitas", "sempre")],
  ]
  return (
    <div className="absolute inset-0 flex flex-col bg-background">
      <div className={cn(rolagem, "pb-10")}>
        <Cena />
        <div className="relative -mt-7 rounded-t-folha bg-background pt-1">
          <header className="px-4 pt-4 pb-5">
            <h1 className="disp text-titulo-1 leading-9 font-bold text-balance">{VILA.nome}</h1>
            <p className="text-corpo-p leading-5 text-muted-foreground">{deCasa.length ? `Hoje também ${deCasa.length > 1 ? "entram" : "entra"} ${deCasa.map((f) => f.nome.split(" ")[0]).join(" e ")}, da sua lista.` : "Só quem mora aqui vê esta área."}</p>
          </header>
          {v.chegada ? <NaPortaria /> : <Proximo />}

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(4.5rem,40%),1fr))] gap-x-2.5 gap-y-4 px-4 pt-6">
            {ATALHOS.map(([src, nome, abrir]) => (
              <button key={nome} type="button" onClick={abrir} className="toque flex min-w-0 flex-col items-center rounded-folha text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
                <Objeto src={src} className="aspect-square w-full rounded-folha" />
                <span className="mt-2 max-w-full text-corpo-p leading-5 font-semibold [overflow-wrap:anywhere]">{nome}</span>
              </button>
            ))}
          </div>

          {pacotes.length > 0 && (
            <>
              <Titulo acao="Ver todas" onAcao={() => abrirVila("encomendas")}>{contar(pacotes.length, "encomenda chegou", "encomendas chegaram")}</Titulo>
              <button type="button" onClick={() => (pacotes.length > 1 ? abrirVila("encomendas") : abrirFolha({ tipo: "vila", qual: "encomenda", id: pacotes[0].id }))} className="toque mx-4 flex w-[calc(100%-2rem)] flex-wrap items-center gap-x-4 overflow-hidden rounded-folha bg-secondary text-left text-secondary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                <Objeto src={OBJ.caixa} className="h-32 min-w-32 flex-1 basis-32" />
                <span className="min-w-0 flex-[1.4] basis-36 py-3 pr-4 pl-4 sm:pl-0">
                  {pacotes.slice(0, 2).map((x) => (
                    <span key={x.id} className="block py-1">
                      <b className="block text-corpo leading-6 font-semibold">{x.tipo}</b>
                      <span className="block text-corpo-p leading-5">{x.onde}</span>
                    </span>
                  ))}
                </span>
              </button>
            </>
          )}

          {votacao && (
            <>
              <Titulo acao="Ver votações" onAcao={() => abrirVila("avisos", "votacoes")}>{votou ? "Sua casa já votou" : "A vila está decidindo"}</Titulo>
              <button type="button" onClick={() => abrirVila("votacao", votacao.id)} className="toque mx-4 block w-[calc(100%-2rem)] overflow-hidden rounded-folha bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                <img src={votou ? OBJ.urna : FOTO[votacao.foto]} alt="" draggable={false} className="block aspect-[16/9] w-full object-cover" />
                <span className="block p-4">
                  <span className="block text-corpo-p leading-5 font-semibold text-primary">{faltam(votacao.ate)}</span>
                  <b className="disp block text-titulo-3 leading-7 font-semibold">{votacao.titulo}</b>
                  <Progresso valor={(votosDe(votacao, v) / VILA.casas) * 100} rotulo="Casas que votaram" className="mt-3 mb-2" />
                  <span className="block text-corpo-p leading-5 text-muted-foreground">{votosDe(votacao, v)} de {VILA.casas} casas votaram</span>
                </span>
              </button>
            </>
          )}

          <Titulo acao="Ver todos" onAcao={() => abrirVila("avisos")}>Avisos da vila</Titulo>
          <div className="sem-barra flex snap-x items-start scroll-px-4 gap-3 overflow-x-auto px-4">
            {avisos.slice(0, 3).map((a) => (
              <button key={a.id} type="button" onClick={() => abrirFolha({ tipo: "vila", qual: "aviso", id: a.id })} className="toque w-[min(15rem,82%)] flex-none snap-start rounded-folha text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                <span className="relative block">
                  <img src={FOTO[a.foto]} alt="" draggable={false} className="block aspect-[4/3] w-full rounded-folha object-cover" />
                  {!v.lidos.includes(a.id) && <span className="absolute top-3 left-3 rounded-pilula bg-background px-2.5 py-1 text-legenda font-semibold text-primary">{a.importante ? "Importante" : "Novo"}</span>}
                </span>
                <b className="block px-1 pt-2 text-corpo leading-6 font-semibold [overflow-wrap:anywhere]">{a.titulo}</b>
                <span className="block px-1 text-corpo-p leading-5 text-muted-foreground">{a.data === hoje ? "Hoje" : diaCurto(a.data)}</span>
              </button>
            ))}
          </div>

          <Titulo acao="Ver todos" onAcao={() => abrirVila("reservar")}>Espaços da vila</Titulo>
          {reserva && (
            <button type="button" onClick={() => abrirFolha({ tipo: "vila", qual: "reserva", id: reserva.id })} className="toque mx-4 mb-4 flex w-[calc(100%-2rem)] items-center gap-3 rounded-folha bg-noite px-4 py-3 text-left text-noite-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
              <Icon name="event" fill />
              <span className="min-w-0 flex-1 text-corpo leading-6"><b className="font-semibold">Sua reserva: {espacoDaVila(reserva.espaco).nome}.</b> {diaCurto(reserva.data)}, {periodo(reserva.ini, reserva.fim)}.</span>
              <Icon name="chevron_right" />
            </button>
          )}
          <div className="sem-barra flex snap-x items-start scroll-px-4 gap-3 overflow-x-auto px-4">
            {ESPACOS_VILA.map((x) => {
              const h = livreEm(v, x.id)
              return (
                <button key={x.id} type="button" onClick={() => abrirVila("espaco", x.id)} className="toque w-[min(15rem,82%)] flex-none snap-start rounded-folha text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                  <img src={FOTO[x.id]} alt="" draggable={false} className="block aspect-[4/3] w-full rounded-folha object-cover" />
                  <b className="block px-1 pt-2 text-corpo leading-6 font-semibold">{x.nome}</b>
                  <span className="block px-1 text-corpo-p leading-5 text-muted-foreground">{h ? `Livre ${h.data === hoje ? "hoje" : h.data === somaDias(hoje, 1) ? "amanhã" : diaCurto(h.data).toLowerCase()}, às ${hora(h.ini)}` : "Sem horário por enquanto"}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <BotaoIcone variante="vidro" icone="arrow_back" rotulo="Voltar" onClick={voltar} className="absolute top-2 left-2 z-20" />
      <MenuVila atual="inicio" />
    </div>
  )
}

const MAIS: [SecaoVila, string, string, string][] = [
  ["reservar", FOTO.salao, "Reservar", "Churrasqueira, salão, quadra"],
  ["casa", FOTO.casa, "Minha casa", "Família, carro e animais"],
]
export function TelaMais() {
  const { v } = useVila()
  const abertos = v.chamados.filter((c) => c.etapa < 2).length
  const marcadas = v.reservas.filter((r) => r.estado !== "cancelada" && !passou(r)).length
  return (
    <Moldura titulo="Mais" aba="mais">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3 px-4 pt-2">
        {MAIS.map(([id, foto, nome, desc]) => (
          <button key={id} type="button" onClick={() => abrirVila(id)} className="toque overflow-hidden rounded-folha bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
            <img src={foto} alt="" draggable={false} className="block aspect-[4/3] w-full object-cover object-[50%_75%]" />
            <span className="block px-3 pt-2.5 pb-3">
              <b className="block text-corpo leading-6 font-semibold">{nome}</b>
              <span className="block text-corpo-p leading-5 text-muted-foreground">{desc}</span>
            </span>
          </button>
        ))}
      </div>
      <div className={blocoLista + " mt-4"}>
        <Linha foto={OBJ.conserto} titulo="Pedidos à administração" desc={abertos ? contar(abertos, "em andamento", "em andamento") : "Conserto, mudança, vistoria"} onClick={() => abrirVila("pedidos")} />
        <Linha foto={OBJ.churrasqueira} titulo="Minhas reservas" desc={marcadas ? contar(marcadas, "marcada", "marcadas") : "Nenhuma marcada"} onClick={() => abrirVila("reservas")} />
        <Linha foto={OBJ.urna} titulo="Votações" desc="Um voto por casa" onClick={() => abrirVila("avisos", "votacoes")} />
        <Linha foto={OBJ.caderno} titulo="Regras e documentos" desc="Silêncio, obras, mudança e atas" onClick={() => abrirVila("documentos")} />
      </div>
      <h2 className="disp px-4 pt-7 pb-2 text-titulo-3 leading-7 font-semibold">Emergência</h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(6rem,100%),1fr))] gap-2 px-4">
        {[["192", "Ambulância"], ["193", "Bombeiros"], ["190", "Polícia"]].map(([n, nome]) => (
          <a key={n} href={"tel:" + n} aria-label={`Ligar para ${nome}, ${n}`} className="toque rounded-folha bg-card px-3 py-3 text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
            <b className="disp num block text-titulo-2 leading-8 font-bold text-primary">{n}</b>
            <span className="block text-corpo-p leading-5">{nome}</span>
          </a>
        ))}
      </div>
    </Moldura>
  )
}

/* Cartão no Explorar: só para quem mora na vila */
export function CartaoVila() {
  const e = useEstado()
  if (e.cidade === "belem" || e.visitante || e.cidadeNova || !moraNaVila(e)) return null
  const v = e.vila
  const pacotes = v.encomendas.filter((x) => x.estado === "esperando").length
  return (
    <section aria-label="Minha vila" className="px-4 pt-6">
      <button type="button" onClick={() => abrirVila("inicio")} className="toque block w-full overflow-hidden rounded-folha bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
        <img src={v.chegada ? FOTO.portaria : cartao} alt="" draggable={false} className="block aspect-[2.4] w-full object-cover object-[50%_72%]" />
        <span className="flex items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1">
            <b className="disp block text-titulo-3 leading-7 font-semibold">{v.chegada ? "Alguém na portaria" : VILA.nome}</b>
            <span className="block text-corpo-p leading-5 text-muted-foreground">{v.chegada ? `${v.chegada.nome} espera a sua resposta.` : pacotes ? contar(pacotes, "encomenda para retirar", "encomendas para retirar") : "Visitas, encomendas, avisos e reservas"}</span>
          </span>
          <Icon name="chevron_right" className="text-muted-foreground" />
        </span>
      </button>
    </section>
  )
}
export function LinhaVila() {
  const e = useEstado()
  if (moraNaVila(e)) return <LinhaAjuste icone="holiday_village" titulo="Minha vila" desc={`${VILA.nome}, casa ${e.vila.casa}`} onClick={() => abrirVila("inicio")} />
  return <LinhaAjuste icone="holiday_village" titulo="Moro em uma vila" desc={nivel(e) === 2 && e.vila.situacao === "analise" ? "Pedido em análise" : "Entre com o código da administração."} onClick={() => abrirVila("entrar")} />
}
