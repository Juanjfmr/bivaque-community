import * as React from "react"
import { Botao, Campo, Entrada, Estado, Etiqueta, Icon, Interruptor, Progresso, Radio, RadioGrupo, Segmentado, SeloFila, Avatar, BotaoIcone, contar, toast } from "@/ds"
import { cn } from "@/lib/utils"
import { vibrar } from "@/lib/toque"
import { abrirFolha, abrirVila, type SecaoVila } from "@/app/store"
import { desistirDaVila, pausarFrequente, pedirVila, tirarDaCasa, votar } from "@/app/vila"
import { diaCurto, diaDe, diaLongo, hojeE, hora, passou, periodo, somaDias } from "@/data/clube"
import { DIAS_ANTES, DOCUMENTOS, ESPACOS_VILA, FAMILIA_VILA, TIPOS, VILA, aberta, avisosDaVila, diasDe, espacoDaVila, faixasLivres, livreEm, visitaVale, votacoesDe, votosDe, type ReservaVila, type Visita } from "@/data/vila-morador"
import { Linha, Marca, blocoLista, tituloParte } from "@/screens/clube/pecas"
import { quando } from "@/screens/clube/gente"
import { NaPortaria, TelaInicio, TelaMais } from "./inicio"
import { FOTO, Moldura, OBJ, OBJ_DA_VISITA, Objeto, erroFolha, useVila } from "./pecas"

export const quandoVem = (x: Visita) => `${diaCurto(x.data)}, ${x.ini ? periodo(x.ini, x.fim!) : "o dia todo"}`
function EstadoVisita({ x }: { x: Visita }) {
  if (x.estado === "entrou") return <Marca tom="sucesso" icone="check_circle">Entrou às {x.hora}</Marca>
  if (x.estado === "recusada") return <Marca tom="perigo" icone="block">Entrada recusada</Marca>
  return <Etiqueta>{x.estado === "cancelada" ? "Cancelada" : "Não veio"}</Etiqueta>
}
/* linha com o objeto na frente, para os três tipos de entrada e as encomendas */
function LinhaObjeto({ src, titulo, desc, extra, onClick }: { src: string; titulo: string; desc: string; extra?: React.ReactNode; onClick: () => void }) {
  return <Linha foto={src} titulo={titulo} desc={desc} extra={extra} onClick={onClick} />
}

/* ---------- Visitas ---------- */
function TelaVisitas({ alvo }: { alvo?: string }) {
  const { v } = useVila()
  const [aba, setAba] = React.useState(alvo === "sempre" ? "sempre" : "vem")
  const vem = v.visitas.filter(visitaVale).sort((a, b) => (a.data + (a.ini || "")).localeCompare(b.data + (b.ini || "")))
  const foram = v.visitas.filter((x) => !visitaVale(x)).sort((a, b) => b.data.localeCompare(a.data))
  return (
    <Moldura titulo="Visitas" aba="visitas">
      <NaPortaria className="mt-2 mb-4" />
      <Segmentado id="vila-visitas" rotulo="Quais entradas" className="mx-4 mt-1 mb-4" ops={[["vem", "Quem vem"], ["sempre", "Sempre"], ["foram", "Histórico"]]} valor={aba} onChange={setAba} />
      {aba === "vem" && (
        <>
          <div className="px-4 pb-4"><Botao cheio tamanho="g" icone="add" onClick={() => abrirFolha({ tipo: "vila", qual: "liberar" })}>Liberar entrada</Botao></div>
          {vem.length ? (
            <div className={blocoLista}>
              {vem.map((x) => <LinhaObjeto key={x.id} src={OBJ_DA_VISITA[x.tipo]} titulo={x.nome} desc={quandoVem(x)} onClick={() => abrirFolha({ tipo: "vila", qual: "visita", id: x.id })} />)}
            </div>
          ) : (
            <Estado ilustracao="festas" titulo="Ninguém marcado" descricao="Libere a entrada antes e a pessoa não espera na portaria." />
          )}
        </>
      )}
      {aba === "sempre" && (
        <>
          <p className="px-4 pb-4 text-corpo-p leading-5 text-muted-foreground">Família, diarista, babá: a portaria deixa entrar nos dias que você escolher, sem perguntar.</p>
          {v.frequentes.length > 0 && (
            <ul className={blocoLista}>
              {v.frequentes.map((f) => (
                <li key={f.id} className="flex items-center gap-2 pr-4">
                  <button type="button" onClick={() => abrirFolha({ tipo: "vila", qual: "sempre", id: f.id })} className="toque flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                    <Avatar iniciais={iniciais(f.nome)} />
                    <span className="min-w-0 flex-1">
                      <b className="block text-corpo leading-6 font-semibold [overflow-wrap:anywhere]">{f.nome}</b>
                      <span className="block text-corpo-p leading-5 text-muted-foreground">{f.quem}. {f.pausado ? "Entrada pausada" : diasDe(f.dias)}</span>
                    </span>
                  </button>
                  <Interruptor checked={!f.pausado} aria-label={`${f.nome} pode entrar`} onCheckedChange={(on) => { const r = pausarFrequente(f.id, !on); if (r) toast.error(r) }} />
                </li>
              ))}
            </ul>
          )}
          <div className="px-4 pt-4"><Botao cheio tamanho="g" variante="tonal" icone="person_add" onClick={() => abrirFolha({ tipo: "vila", qual: "liberar", id: "sempre" })}>Pôr alguém na lista</Botao></div>
        </>
      )}
      {aba === "foram" && (foram.length ? (
        <div className={blocoLista}>
          {foram.map((x) => <LinhaObjeto key={x.id} src={OBJ_DA_VISITA[x.tipo]} titulo={x.nome} desc={`${TIPOS[x.tipo].nome}. ${diaCurto(x.data)}`} extra={<EstadoVisita x={x} />} onClick={() => abrirFolha({ tipo: "vila", qual: "visita", id: x.id })} />)}
        </div>
      ) : <Estado titulo="Nada por aqui ainda" descricao="Quem entrou para a sua casa aparece aqui. Só a sua família vê." />)}
    </Moldura>
  )
}
const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).filter((_, i, a) => i === 0 || i === a.length - 1).map((p) => p[0]).join("").toUpperCase()

/* ---------- Encomendas ---------- */
function TelaEncomendas() {
  const { v } = useVila()
  const espera = v.encomendas.filter((x) => x.estado === "esperando")
  const foram = v.encomendas.filter((x) => x.estado === "retirada")
  return (
    <Moldura titulo="Encomendas" descricao={espera.length ? "Mostre o código no balcão da portaria." : "A portaria avisa quando chegar algo para a sua casa."} aba="encomendas">
      {espera.length ? (
        <div className="grid gap-4 px-4 pt-2">
          {espera.map((x) => (
            <button key={x.id} type="button" onClick={() => abrirFolha({ tipo: "vila", qual: "encomenda", id: x.id })} className="toque block w-full overflow-hidden rounded-folha bg-primary text-left text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
              <span className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                <span className="min-w-0 flex-1 basis-36">
                  <span className="block text-corpo-p leading-5 opacity-85">{x.chegou === hojeE() ? "Chegou hoje" : diaCurto(x.chegou) === "Hoje" ? "Chegou hoje" : `Chegou ${diaCurto(x.chegou).toLowerCase()}`}</span>
                  <b className="disp block text-titulo-3 leading-7 font-bold">{x.tipo}</b>
                  <span className="block text-corpo leading-6">{x.de}. {x.onde}.</span>
                </span>
                <img src={x.tipo.startsWith("Carta") ? OBJ.correio : OBJ.caixa} alt="" draggable={false} className="size-24 flex-none rounded-grande object-cover" />
              </span>
              <span className="m-1.5 mt-0 flex flex-wrap items-center gap-x-3 rounded-folha bg-background px-4 py-3 text-foreground">
                <span className="min-w-0 flex-1 basis-32">
                  <span className="block text-legenda text-muted-foreground">Código de retirada</span>
                  <b className="num block text-titulo-3 leading-7 font-semibold tracking-wider">{x.codigo}</b>
                </span>
                <span className="flex items-center gap-1 text-corpo font-semibold text-primary">Abrir <Icon name="chevron_right" /></span>
              </span>
              {x.autorizado && <span className="block px-4 pt-1 pb-3 text-corpo-p leading-5">{x.autorizado} também pode retirar.</span>}
            </button>
          ))}
        </div>
      ) : <Estado ilustracao="mudanca" titulo="Nada para retirar" />}
      {foram.length > 0 && (
        <>
          <h2 className={tituloParte}>Já retiradas</h2>
          <div className={blocoLista}>
            {foram.map((x) => <LinhaObjeto key={x.id} src={x.tipo.startsWith("Carta") ? OBJ.correio : OBJ.caixa} titulo={x.tipo} desc={`${x.quem} retirou. ${diaCurto(x.saiu || x.chegou)}`} onClick={() => abrirFolha({ tipo: "vila", qual: "encomenda", id: x.id })} />)}
          </div>
        </>
      )}
    </Moldura>
  )
}

/* ---------- Avisos e votações ---------- */
function TelaAvisos({ alvo }: { alvo?: string }) {
  const { v } = useVila()
  const [aba, setAba] = React.useState(alvo === "votacoes" ? "votacoes" : "avisos")
  return (
    <Moldura titulo="Avisos" aba="avisos">
      <Segmentado id="vila-avisos" rotulo="O que ver" className="mx-4 mt-1 mb-4" ops={[["avisos", "Avisos"], ["votacoes", "Votações"]]} valor={aba} onChange={setAba} />
      <div className="grid gap-4 px-4">
        {aba === "avisos"
          ? avisosDaVila(v).map((a) => (
              <button key={a.id} type="button" onClick={() => abrirFolha({ tipo: "vila", qual: "aviso", id: a.id })} className="toque block w-full overflow-hidden rounded-folha bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                <img src={FOTO[a.foto]} alt="" draggable={false} className="block aspect-[16/9] w-full object-cover object-[50%_70%]" />
                <span className="block p-4">
                  <span className="block text-corpo-p leading-5 text-muted-foreground">{diaCurto(a.data)}</span>
                  <b className="disp block text-titulo-3 leading-7 font-semibold">{a.titulo}</b>
                  <span className="mt-2 flex flex-wrap gap-1.5 empty:hidden">
                    {a.confirma && !v.confirmados.includes(a.id) ? <Marca tom="perigo" icone="warning">Confirme que leu</Marca> : a.confirma ? <Marca tom="sucesso" icone="check_circle">Leitura confirmada</Marca> : !v.lidos.includes(a.id) && <Etiqueta tom="primaria">Novo</Etiqueta>}
                  </span>
                </span>
              </button>
            ))
          : votacoesDe(v).map((x) => (
              <button key={x.id} type="button" onClick={() => abrirVila("votacao", x.id)} className="toque block w-full overflow-hidden rounded-folha bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                <img src={FOTO[x.foto]} alt="" draggable={false} className="block aspect-[16/9] w-full object-cover" />
                <span className="block p-4">
                  <span className={cn("block text-corpo-p leading-5", aberta(x) ? "font-semibold text-primary" : "text-muted-foreground")}>{aberta(x) ? `Aberta até ${diaCurto(x.ate).toLowerCase()}` : `Terminou em ${diaCurto(x.ate).toLowerCase()}`}</span>
                  <b className="disp block text-titulo-3 leading-7 font-semibold">{x.titulo}</b>
                  <span className="block text-corpo-p leading-5 text-muted-foreground">{votosDe(x, v)} de {VILA.casas} casas votaram</span>
                  {v.votos[x.id] && <span className="mt-2 flex"><Marca tom="sucesso" icone="check_circle">Sua casa votou</Marca></span>}
                </span>
              </button>
            ))}
      </div>
    </Moldura>
  )
}
function TelaVotacao({ alvo }: { alvo?: string }) {
  const { v } = useVila()
  const x = votacoesDe(v).find((y) => y.id === alvo) || votacoesDe(v)[0]
  const voto = v.votos[x.id] || ""
  const [op, setOp] = React.useState(voto)
  const [erro, setErro] = React.useState("")
  const on = aberta(x)
  const total = votosDe(x, v)
  const maior = Math.max(...x.opcoes.map((o) => o.votos))
  return (
    <Moldura
      foto={FOTO[x.foto]}
      titulo={x.titulo}
      descricao={x.texto}
      rodape={on ? (
        <>
          <p className="pb-2 text-corpo-p leading-5 text-muted-foreground" aria-live="polite">{voto ? `Sua casa votou. Dá para trocar até ${diaCurto(x.ate).toLowerCase()}.` : "Um voto por casa. Ninguém vê a sua escolha."}</p>
          {erroFolha(erro)}
          <Botao cheio tamanho="g" disabled={!op || op === voto} onClick={() => { const r = votar(x.id, op); setErro(r); if (!r) { vibrar(12); toast.success(voto ? "Voto trocado" : "Voto registrado") } }}>{voto ? "Trocar voto" : "Votar"}</Botao>
        </>
      ) : undefined}
    >
      <section className="mx-4 mt-2 rounded-folha bg-card p-4">
        <p className="text-corpo leading-6 font-semibold">{total} de {VILA.casas} casas votaram</p>
        <Progresso valor={(total / VILA.casas) * 100} rotulo="Casas que votaram" className="mt-3 mb-2" />
        <p className="text-corpo-p leading-5 text-muted-foreground">{on ? `O resultado aparece quando terminar, em ${diaLongo(x.ate).toLowerCase()}.` : `Terminou em ${diaLongo(x.ate).toLowerCase()}.`}</p>
      </section>
      <h2 className={tituloParte} id="vila-opcoes">{on ? "Escolha uma opção" : "Resultado"}</h2>
      {on ? (
        <RadioGrupo aria-labelledby="vila-opcoes" value={op} onValueChange={(o) => { setOp(String(o)); setErro("") }} className="grid gap-3 px-4">
          {x.opcoes.map((o) => (
            <label key={o.id} className={cn("flex min-h-16 items-center gap-3 rounded-folha p-4 transition-colors", op === o.id ? "bg-secondary shadow-[inset_0_0_0_2px_var(--primary)]" : "bg-card")}>
              <Radio value={o.id} />
              <span className="min-w-0">
                <b className="block text-corpo leading-6 font-semibold">{o.nome}</b>
                {o.desc && <span className="block text-corpo-p leading-5 text-muted-foreground">{o.desc}</span>}
              </span>
            </label>
          ))}
        </RadioGrupo>
      ) : (
        <ul className="grid gap-3 px-4">
          {x.opcoes.map((o) => (
            <li key={o.id} className={cn("rounded-folha p-4", o.votos === maior ? "bg-secondary" : "bg-card")}>
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <b className="text-corpo leading-6 font-semibold">{o.nome}</b>
                <span className="num text-corpo font-semibold">{Math.round((o.votos / total) * 100)}%</span>
              </span>
              <Progresso valor={(o.votos / total) * 100} rotulo={o.nome} className="my-2" />
              <span className="block text-corpo-p leading-5 text-muted-foreground">{contar(o.votos, "casa", "casas")}{o.votos === maior ? ". Escolhida pela vila" : ""}{voto === o.id ? ". Seu voto" : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </Moldura>
  )
}

/* ---------- Espaços ---------- */
const quandoLivre = (k: string) => (k === hojeE() ? "hoje" : k === somaDias(hojeE(), 1) ? "amanhã" : diaCurto(k).toLowerCase())
function TelaReservar() {
  const { v } = useVila()
  const n = v.reservas.filter((r) => r.estado !== "cancelada" && !passou(r)).length
  return (
    <Moldura titulo="Reservar" descricao="Escolha o lugar e veja os horários livres.">
      <div className={blocoLista + " mt-2 mb-4"}><Linha icone="calendar_month" titulo="Minhas reservas" desc={n ? contar(n, "marcada", "marcadas") : "Nenhuma marcada"} onClick={() => abrirVila("reservas")} /></div>
      <div className="grid gap-5 px-4">
        {ESPACOS_VILA.map((x) => {
          const h = livreEm(v, x.id)
          return (
            <button key={x.id} type="button" onClick={() => abrirVila("espaco", x.id)} className="toque block w-full rounded-folha text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
              <img src={FOTO[x.id]} alt="" draggable={false} className="block aspect-[16/10] w-full rounded-folha object-cover" />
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
function TelaEspaco({ alvo = "" }: { alvo?: string }) {
  const { v } = useVila()
  const x = espacoDaVila(alvo)
  const [data, setData] = React.useState(() => livreEm(v, x.id)?.data || hojeE())
  const [ini, setIni] = React.useState("")
  const dias = Array.from({ length: DIAS_ANTES + 1 }, (_, i) => somaDias(hojeE(), i)).map((k) => ({ k, cheio: !faixasLivres(v, x.id, k).some((f) => f.estado === "livre") }))
  const fs = faixasLivres(v, x.id, data)
  const f = fs.find((y) => y.ini === ini && y.estado === "livre")
  return (
    <Moldura
      foto={FOTO[x.id]}
      titulo={x.nome}
      descricao={`${x.nota} Até ${x.cabem} pessoas.${x.aprova ? " A administração confirma cada reserva." : ""}`}
      rodape={
        <>
          <p className="pb-2 text-corpo-p leading-5 text-muted-foreground" aria-live="polite">{f ? `${diaCurto(data)}, ${periodo(f.ini, f.fim)}` : "Escolha um horário livre para continuar."}</p>
          <Botao cheio tamanho="g" disabled={!f} onClick={() => f && abrirFolha({ tipo: "vila", qual: "revisar", id: `${x.id}/${data}/${f.ini}` })}>Revisar reserva</Botao>
        </>
      }
    >
      <h2 className={cn(tituloParte, "pt-4")}>Dia</h2>
      <div role="radiogroup" aria-label="Dia" className="sem-barra flex scroll-px-4 gap-2 overflow-x-auto px-4 pb-1">
        {dias.map(({ k, cheio }) => {
          const on = k === data
          return (
            <button key={k} type="button" role="radio" aria-checked={on} aria-label={diaLongo(k) + (cheio ? ", sem horário livre" : "")} onClick={() => { vibrar(8); setData(k); setIni("") }} className={cn("toque flex min-h-18 min-w-14 flex-none flex-col items-center justify-center rounded-grande px-2 py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40", on ? "bg-primary text-primary-foreground" : cheio ? "text-muted-foreground shadow-[inset_0_0_0_1px_var(--linha)]" : "bg-card")}>
              <span className={cn("text-legenda", !on && "text-muted-foreground")}>{k === hojeE() ? "hoje" : diaDe(k).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</span>
              <b className={cn("disp num text-titulo-3 leading-7 font-bold", cheio && "font-medium line-through")}>{diaDe(k).getDate()}</b>
            </button>
          )
        })}
      </div>
      <h2 className={cn(tituloParte, "pb-0")}>Horário</h2>
      <p className="px-4 pb-2 text-corpo-p leading-5 text-muted-foreground">{diaLongo(data)}.{fs.length ? "" : " Os horários de hoje já passaram."}</p>
      <div role="radiogroup" aria-label="Horário" className="grid gap-2 px-4">
        {fs.map((y) => {
          const on = y === f
          return (
            <button key={y.ini} type="button" role="radio" aria-checked={on} disabled={y.estado !== "livre"} onClick={() => { vibrar(8); setIni(y.ini) }} className={cn("toque flex min-h-14 flex-wrap items-center justify-between gap-x-3 rounded-grande px-4 py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40", on ? "bg-primary text-primary-foreground" : y.estado === "livre" ? "bg-card" : y.estado === "seu" ? "bg-secondary text-secondary-foreground" : "text-muted-foreground shadow-[inset_0_0_0_1px_var(--linha)]")}>
              <b className={cn("num text-corpo leading-6", y.estado === "ocupado" ? "font-medium line-through" : "font-semibold")}>{periodo(y.ini, y.fim)}</b>
              <span className="text-corpo-p">{y.estado === "livre" ? (on ? "Escolhido" : "Livre") : y.estado === "seu" ? "Sua reserva" : "Ocupado"}</span>
            </button>
          )
        })}
      </div>
    </Moldura>
  )
}
export function EstadoReserva({ r }: { r: ReservaVila }) {
  if (r.estado === "cancelada") return <Etiqueta>Cancelada</Etiqueta>
  if (r.estado === "esperando") return <Marca tom="ceu" icone="schedule">Esperando a administração</Marca>
  return <Marca tom="sucesso" icone="check_circle">Confirmada</Marca>
}
function TelaReservas() {
  const { v } = useVila()
  const lista = [...v.reservas].sort((a, b) => (a.data + a.ini).localeCompare(b.data + b.ini))
  return (
    <Moldura titulo="Minhas reservas" rodape={<Botao cheio tamanho="g" icone="add" onClick={() => abrirVila("reservar")}>Nova reserva</Botao>}>
      {lista.length ? (
        <div className={blocoLista + " mt-2"}>{lista.map((r) => <Linha key={r.id} foto={FOTO[r.espaco]} titulo={espacoDaVila(r.espaco).nome} desc={`${diaCurto(r.data)}, ${periodo(r.ini, r.fim)}`} extra={<EstadoReserva r={r} />} onClick={() => abrirFolha({ tipo: "vila", qual: "reserva", id: r.id })} />)}</div>
      ) : <Estado ilustracao="festas" titulo="Nenhuma reserva marcada" descricao="Escolha um espaço e veja os horários livres." />}
    </Moldura>
  )
}

/* ---------- Administração, documentos e casa ---------- */
function TelaPedidos() {
  const { e, v } = useVila()
  return (
    <Moldura titulo="Pedidos à administração" descricao="Conserto, mudança, vistoria e o que mais precisar." rodape={<Botao cheio tamanho="g" icone="edit" onClick={() => abrirFolha({ tipo: "vila", qual: "pedir" })}>Novo pedido</Botao>}>
      {v.chamados.length ? (
        <div className="grid gap-3 px-4 pt-2">
          {v.chamados.map((c) => (
            <button key={c.id} type="button" onClick={() => abrirFolha({ tipo: "vila", qual: "pedido", id: c.id })} className="toque block w-full rounded-folha bg-card p-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
              <span className="flex flex-wrap items-center gap-3">
                <Objeto src={c.foto || (/^(Conserto|Ilumina)/.test(c.assunto) ? OBJ.conserto : OBJ.casa)} className="size-16 rounded-medio" />
                <span className="min-w-0 flex-1 basis-36">
                  <b className="block text-corpo leading-6 font-semibold">{c.assunto}</b>
                  <span className="line-clamp-2 text-corpo-p leading-5 text-muted-foreground">{c.texto}</span>
                </span>
              </span>
              <Progresso valor={[12, 55, 100][c.etapa]} rotulo="Andamento" className="mt-4 mb-2" />
              <span className="flex flex-wrap justify-between gap-x-3 text-corpo-p leading-5">
                {e.fila.has(c.id) ? <SeloFila /> : <b className="font-semibold text-primary">{["Recebido", "Em andamento", "Resolvido"][c.etapa]}</b>}
                <span className="text-muted-foreground">{quando(c.em)}</span>
              </span>
            </button>
          ))}
        </div>
      ) : <Estado ilustracao="casa" titulo="Nenhum pedido ainda" descricao="Conte o que precisa e acompanhe cada passo por aqui." />}
    </Moldura>
  )
}
function TelaDocumentos() {
  const icones: Record<string, string> = { regras: "menu_book", mudanca: "local_shipping", ata: "docs" }
  return (
    <Moldura foto={FOTO.jardim} titulo="Regras e documentos" descricao="O combinado da vila, em poucas palavras.">
      <div className={blocoLista + " mt-2"}>{DOCUMENTOS.map((d) => <Linha key={d.id} icone={icones[d.id]} titulo={d.titulo} desc={d.desc} onClick={() => abrirFolha({ tipo: "vila", qual: "documento", id: d.id })} />)}</div>
    </Moldura>
  )
}
function ItemCasa({ icone, foto, titulo, desc, onTirar }: { icone?: string; foto?: React.ReactNode; titulo: string; desc: string; onTirar?: () => void }) {
  return (
    <li className="flex items-center gap-3 py-3 pr-2 pl-4">
      {foto || <span className="grid size-12 flex-none place-items-center rounded-medio bg-secondary text-primary"><Icon name={icone!} /></span>}
      <span className="min-w-0 flex-1">
        <b className="block text-corpo leading-6 font-semibold [overflow-wrap:anywhere]">{titulo}</b>
        <span className="block text-corpo-p leading-5 text-muted-foreground">{desc}</span>
      </span>
      {onTirar && <BotaoIcone icone="close" rotulo={`Tirar ${titulo}`} onClick={onTirar} />}
    </li>
  )
}
function TelaCasa() {
  const { e, v } = useVila()
  return (
    <Moldura foto={FOTO.casa} titulo={`Casa ${v.casa}`} descricao={`${VILA.nome}. Só você e a portaria veem estes dados.`}>
      <h2 className={tituloParte}>Quem mora</h2>
      <ul className={blocoLista}>
        <ItemCasa foto={<Avatar foto={e.foto} iniciais={iniciais(e.nome) || undefined} />} titulo={e.nome || "Você"} desc="Responsável pela casa" />
        {FAMILIA_VILA.map((p) => <ItemCasa key={p.id} foto={<Avatar iniciais={iniciais(p.nome)} />} titulo={p.nome} desc={`${p.papel}, ${p.idade} anos`} />)}
      </ul>
      <Botao variante="texto" className="ml-1" onClick={() => abrirFolha({ tipo: "vila", qual: "pedir", id: "Outro assunto" })}>Mudou alguém? Avise a administração</Botao>
      <h2 className={tituloParte}>Carros e motos</h2>
      {v.veiculos.length > 0 && <ul className={blocoLista}>{v.veiculos.map((x) => <ItemCasa key={x.id} icone="directions_car" titulo={x.nome} desc={`Placa ${x.placa}`} onTirar={() => tirarDaCasa(x.id)} />)}</ul>}
      <Botao variante="texto" icone="add" className="ml-1" onClick={() => abrirFolha({ tipo: "vila", qual: "veiculo" })}>Incluir carro ou moto</Botao>
      <h2 className={tituloParte}>Animais</h2>
      {v.animais.length > 0 && <ul className={blocoLista}>{v.animais.map((x) => <ItemCasa key={x.id} icone="pets" titulo={x.nome} desc={x.tipo} onTirar={() => tirarDaCasa(x.id)} />)}</ul>}
      <Botao variante="texto" icone="add" className="ml-1" onClick={() => abrirFolha({ tipo: "vila", qual: "animal" })}>Incluir animal</Botao>
    </Moldura>
  )
}

/* Entrar: o código vem da administração, então o app nunca mostra uma lista de vilas */
function TelaEntrar() {
  const { v } = useVila()
  const [codigo, setCodigo] = React.useState("")
  const [casa, setCasa] = React.useState("")
  const [erros, setErros] = React.useState<{ codigo?: string; casa?: string; geral?: string }>({})
  if (v.situacao === "analise")
    return (
      <Moldura aberta foto={FOTO.portaria} titulo="Pedido em análise" descricao={`Casa ${v.pedido?.casa}. Enviado em ${quando(v.pedido?.em || 0)}. Protocolo ${v.pedido?.protocolo}.`}>
        <p className="px-4 pt-2 text-corpo leading-6">A administração confere se você mora na casa. Quando aprovar, a vila aparece no seu Explorar.</p>
        <Botao variante="texto" className="mt-2 ml-1" onClick={desistirDaVila}>Retirar pedido</Botao>
      </Moldura>
    )
  if (v.situacao === "morador")
    return <Moldura foto={FOTO.rua} titulo={VILA.nome} descricao={`Você já mora na casa ${v.casa}.`}><div className="px-4 pt-2"><Botao cheio tamanho="g" onClick={() => abrirVila("inicio")}>Abrir a vila</Botao></div></Moldura>
  return (
    <Moldura aberta foto={FOTO.rua} titulo="Entrar na minha vila" descricao="Visitas, encomendas, avisos e reservas da sua vila em um lugar só.">
      <form
        noValidate
        className="grid gap-5 px-4 pt-3"
        onSubmit={(ev) => {
          ev.preventDefault()
          const f = { codigo: codigo.trim().length < 6 ? "O código tem pelo menos 6 letras ou números." : undefined, casa: casa.trim() ? undefined : "Escreva o número da casa." }
          setErros(f)
          if (f.codigo || f.casa) return document.getElementById(f.codigo ? "vila-codigo" : "vila-casa")?.focus()
          const r = pedirVila(casa.trim())
          if (r) setErros({ geral: r })
        }}
      >
        <Campo id="vila-codigo" rotulo="Código da vila" ajuda="A administração entrega este código a quem mora na vila." erro={erros.codigo}>
          <Entrada id="vila-codigo" value={codigo} maxLength={12} autoComplete="off" autoCapitalize="characters" aria-invalid={!!erros.codigo} onChange={(ev) => { setCodigo(ev.target.value.toUpperCase()); setErros({}) }} />
        </Campo>
        <Campo id="vila-casa" rotulo="Número da casa" erro={erros.casa}>
          <Entrada id="vila-casa" value={casa} maxLength={8} autoComplete="off" inputMode="numeric" aria-invalid={!!erros.casa} onChange={(ev) => { setCasa(ev.target.value); setErros({}) }} />
        </Campo>
        <p className="text-corpo-p leading-5 text-muted-foreground">Quem não mora na vila não vê que você mora nela. Nem no seu perfil.</p>
        {erroFolha(erros.geral || "")}
        <Botao type="submit" cheio tamanho="g">Enviar pedido</Botao>
      </form>
    </Moldura>
  )
}

const TELAS: Record<SecaoVila, (p: { alvo?: string }) => React.ReactNode> = {
  inicio: TelaInicio, visitas: TelaVisitas, encomendas: TelaEncomendas, avisos: TelaAvisos, votacao: TelaVotacao, mais: TelaMais, reservar: TelaReservar, espaco: TelaEspaco,
  reservas: TelaReservas, pedidos: TelaPedidos, documentos: TelaDocumentos, casa: TelaCasa, entrar: TelaEntrar,
}
export function TelaVila({ id, alvo }: { id: SecaoVila; alvo?: string }) {
  const T = TELAS[id] || TelaInicio
  return <T alvo={alvo} />
}
