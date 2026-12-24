import * as React from "react"
import { AreaDeTexto, Botao, Campo, CampoFoto, Entrada, Estado, FolhaCabecalho, Icon, Segmentado, Selecao, SeloFila, toast } from "@/ds"
import { cn } from "@/lib/utils"
import { copiar } from "@/lib/copiar"
import { abrirFolha, abrirVila, fecharFolha, ler, voltar, type FolhaDaVila } from "@/app/store"
import { abrirChamado, autorizarRetirada, cancelarReservaVila, cancelarVisita, confirmarAviso, lerAvisoVila, liberar, liberarSempre, porNaCasa, reservarNaVila, tirarFrequente } from "@/app/vila"
import { dataCheia, diaCurto, diaLongo, hojeE, passou, periodo, somaDias } from "@/data/clube"
import { ASSUNTOS_VILA, DOCUMENTOS, ETAPAS, FAMILIA_VILA, SEMANA, TIPOS, VILA, avisosDaVila, diaInteiro, diasDe, espacoDaVila, visitaVale, type TipoVisita } from "@/data/vila-morador"
import { Codigo } from "@/screens/clube/pecas"
import { quando } from "@/screens/clube/gente"
import { Dado, FOTO, Sumiu, erroFolha, useVila } from "./pecas"
import { EstadoReserva, quandoVem } from "./telas"

const corpo = "sem-barra min-h-0 overflow-y-auto overscroll-contain pb-[max(20px,env(safe-area-inset-bottom))]"
const dentro = "grid gap-5 px-6 pt-3"
const Lugar = ({ foto }: { foto: string }) => <img src={foto} alt="" draggable={false} className="mx-6 mt-2 block h-40 w-[calc(100%-3rem)] rounded-folha object-cover object-[50%_70%]" />
const limpo = (t: string) => t.trim().replace(/\s+/g, " ")

export function FolhaVila({ f }: { f: FolhaDaVila }) {
  const id = f.id || ""
  const T = { liberar: Liberar, visita: Passe, sempre: Sempre, encomenda: DetalheEncomenda, aviso: DetalheAviso, revisar: Revisar, reserva: DetalheReserva, pedir: Pedir, pedido: Pedido, documento: Doc, veiculo: NovoVeiculo, animal: NovoAnimal }[f.qual]
  return <div className={corpo}><T id={id} /></div>
}
async function enviar(texto: string, codigo: string) {
  try {
    if (navigator.share) return await navigator.share({ text: texto })
  } catch (x) {
    if (x instanceof DOMException && x.name === "AbortError") return
  }
  if (await copiar(texto)) toast("Mensagem copiada. Cole na conversa.")
  else toast.error("Não deu para enviar. Anote o código: " + codigo)
}

/* ---------- Entrada ---------- */
function Liberar({ id }: { id: string }) {
  const hoje = hojeE()
  const [tipo, setTipo] = React.useState<TipoVisita>("visita")
  const [quandoE, setQuando] = React.useState(id === "sempre" ? "sempre" : "dia")
  const [nome, setNome] = React.useState("")
  const [quem, setQuem] = React.useState("")
  const [dia, setDia] = React.useState(hoje)
  const [hora, setHora] = React.useState(false)
  const [ini, setIni] = React.useState("14:00")
  const [fim, setFim] = React.useState("18:00")
  const [placa, setPlaca] = React.useState("")
  const [dias, setDias] = React.useState<number[]>([])
  const [erros, setErros] = React.useState<{ nome?: string; geral?: string }>({})
  const sempre = quandoE === "sempre"
  const t = TIPOS[sempre ? "visita" : tipo]
  return (
    <>
      <FolhaCabecalho titulo={sempre ? "Quem entra sempre" : "Liberar entrada"} />
      <form
        noValidate
        className={dentro}
        onSubmit={(ev) => {
          ev.preventDefault()
          if (limpo(nome).length < 3) {
            setErros({ nome: "Escreva o nome, para a portaria conferir." })
            return document.getElementById("vila-nome")?.focus()
          }
          const r = sempre ? liberarSempre({ nome: limpo(nome), quem: limpo(quem) || "Da família", dias }) : liberar({ nome: limpo(nome), tipo, data: dia, ini: hora ? ini : undefined, fim: hora ? fim : undefined, placa: placa.trim() || undefined })
          if ("erro" in r) return setErros({ geral: r.erro })
          abrirFolha({ tipo: "vila", qual: sempre ? "sempre" : "visita", id: r.id })
        }}
      >
        <Segmentado id="vila-quando" rotulo="Com que frequência" ops={[["dia", "Um dia"], ["sempre", "Toda semana"]]} valor={quandoE} onChange={(x) => { setQuando(x); setErros({}) }} />
        {!sempre && (
          <div role="radiogroup" aria-label="Quem vem" className="grid grid-cols-[repeat(auto-fit,minmax(min(5.5rem,100%),1fr))] gap-2">
            {(Object.keys(TIPOS) as TipoVisita[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={tipo === k} onClick={() => setTipo(k)} className={cn("toque flex min-h-20 flex-col items-center justify-center gap-1 rounded-folha px-2 py-3 text-corpo-p font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40", tipo === k ? "bg-primary text-primary-foreground" : "bg-card")}>
                <Icon name={TIPOS[k].icone} fill={tipo === k} className={cn("text-titulo-2", tipo !== k && "text-primary")} />
                {TIPOS[k].nome}
              </button>
            ))}
          </div>
        )}
        <Campo id="vila-nome" rotulo={t.campo} erro={erros.nome}>
          <Entrada id="vila-nome" value={nome} maxLength={60} autoComplete="off" autoCapitalize="words" placeholder={t.exemplo} aria-invalid={!!erros.nome} onChange={(ev) => { setNome(ev.target.value); setErros({}) }} />
        </Campo>
        {sempre ? (
          <>
            <Campo id="vila-quem" rotulo="Quem é" opcional><Entrada id="vila-quem" value={quem} maxLength={30} autoComplete="off" placeholder="Avó, diarista, babá" onChange={(ev) => setQuem(ev.target.value)} /></Campo>
            <fieldset>
              <legend className="pb-2 text-corpo font-semibold">Em quais dias?</legend>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(2.4rem,1fr))] gap-1">
                {SEMANA.map((s, i) => {
                  const on = dias.includes(i)
                  return <button key={s} type="button" aria-pressed={on} aria-label={diaInteiro(i)} onClick={() => { setDias(on ? dias.filter((x) => x !== i) : [...dias, i]); setErros({}) }} className={cn("toque min-h-12 rounded-medio px-1 text-corpo-p font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40", on ? "bg-primary text-primary-foreground" : "bg-card")}>{s}</button>
                })}
              </div>
            </fieldset>
          </>
        ) : (
          <>
            <Campo id="vila-dia" rotulo="Dia"><Entrada id="vila-dia" type="date" value={dia} min={hoje} max={somaDias(hoje, 60)} onChange={(ev) => { if (ev.target.value) setDia(ev.target.value); setErros({}) }} /></Campo>
            {hora ? (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(7.5rem,100%),1fr))] gap-3">
                <Campo id="vila-ini" rotulo="Das"><Entrada id="vila-ini" type="time" value={ini} onChange={(ev) => { if (ev.target.value) setIni(ev.target.value); setErros({}) }} /></Campo>
                <Campo id="vila-fim" rotulo="Até"><Entrada id="vila-fim" type="time" value={fim} onChange={(ev) => { if (ev.target.value) setFim(ev.target.value); setErros({}) }} /></Campo>
              </div>
            ) : <Botao variante="tonal" icone="schedule" className="-mt-2 justify-self-start" onClick={() => setHora(true)}>Marcar horário</Botao>}
            {tipo !== "entrega" && <Campo id="vila-placa" rotulo="Placa do carro" opcional><Entrada id="vila-placa" value={placa} maxLength={8} autoComplete="off" autoCapitalize="characters" onChange={(ev) => setPlaca(ev.target.value.toUpperCase())} /></Campo>}
          </>
        )}
        {erroFolha(erros.geral || "")}
        <Botao type="submit" cheio tamanho="g">{sempre ? "Pôr na lista" : "Liberar entrada"}</Botao>
      </form>
    </>
  )
}
function Passe({ id }: { id: string }) {
  const { v } = useVila()
  const [erro, setErro] = React.useState("")
  const x = v.visitas.find((y) => y.id === id)
  if (!x) return <Sumiu titulo="Entrada" />
  const vale = visitaVale(x)
  const texto = `Sua entrada na ${VILA.nome} está liberada\n${diaLongo(x.data)}${x.ini ? `, ${periodo(x.ini, x.fim!)}` : ""}\nMostre este código na portaria: ${x.codigo}`
  return (
    <>
      <FolhaCabecalho titulo={x.nome} descricao={`${TIPOS[x.tipo].nome}. ${quandoVem(x)}.${x.placa ? ` Placa ${x.placa}.` : ""}`} />
      <div className={dentro}>
        {vale ? (
          <>
            <Codigo valor={x.codigo} rotulo="Código de entrada" />
            <div className="grid gap-2">
              <Botao cheio tamanho="g" icone="share" onClick={() => enviar(texto, x.codigo)}>Enviar código</Botao>
              <Botao cheio variante="texto" className="text-destructive" onClick={() => { const r = cancelarVisita(id); if (r) setErro(r); else fecharFolha() }}>Cancelar entrada</Botao>
              {erroFolha(erro)}
            </div>
          </>
        ) : (
          <>
            <Dado icone={x.estado === "entrou" ? "check_circle" : "block"}>{x.estado === "entrou" ? `Entrou às ${x.hora}` : x.estado === "recusada" ? `Você recusou às ${x.hora}` : x.estado === "cancelada" ? "Você cancelou esta entrada" : "O dia passou e ninguém usou o código"}</Dado>
            <Botao cheio tamanho="g" variante="tonal" onClick={() => { const r = liberar({ nome: x.nome, tipo: x.tipo, data: hojeE(), placa: x.placa }); if ("erro" in r) setErro(r.erro); else abrirFolha({ tipo: "vila", qual: "visita", id: r.id }) }}>Liberar de novo para hoje</Botao>
            {erroFolha(erro)}
          </>
        )}
      </div>
    </>
  )
}
function Sempre({ id }: { id: string }) {
  const { v } = useVila()
  const [erro, setErro] = React.useState("")
  const f = v.frequentes.find((y) => y.id === id)
  if (!f) return <Sumiu titulo="Quem entra sempre" />
  return (
    <>
      <FolhaCabecalho titulo={f.nome} descricao={`${f.quem}. ${diasDe(f.dias)}.`} />
      <div className={dentro}>
        <Codigo valor={f.codigo} rotulo="Código de entrada" apagado={f.pausado} />
        {f.pausado && <p className="text-center text-corpo leading-6 font-semibold">Entrada pausada. Ligue de novo na lista.</p>}
        <div className="grid gap-2">
          {!f.pausado && <Botao cheio tamanho="g" icone="share" onClick={() => enviar(`Sua entrada na ${VILA.nome} está liberada\n${diasDe(f.dias)}\nMostre este código na portaria: ${f.codigo}`, f.codigo)}>Enviar código</Botao>}
          <Botao cheio variante="texto" className="text-destructive" onClick={() => { const r = tirarFrequente(id); if (r) setErro(r); else fecharFolha() }}>Tirar da lista</Botao>
          {erroFolha(erro)}
        </div>
      </div>
    </>
  )
}

/* ---------- Encomenda ---------- */
function DetalheEncomenda({ id }: { id: string }) {
  const { v } = useVila()
  const [erro, setErro] = React.useState("")
  const x = v.encomendas.find((y) => y.id === id)
  if (!x) return <Sumiu titulo="Encomenda" />
  const espera = x.estado === "esperando"
  return (
    <>
      <FolhaCabecalho titulo={x.tipo} descricao={`${x.de}. Chegou ${x.chegou === hojeE() ? "hoje" : "em " + dataCheia(x.chegou)}.`} />
      <div className={dentro}>
        {espera ? (
          <>
            <Codigo valor={x.codigo} rotulo="Código de retirada" />
            <Dado icone="location_on">Portaria, {x.onde.toLowerCase()}</Dado>
            <Campo id="vila-retira" rotulo="Outra pessoa vai buscar?" ajuda="Ela mostra o mesmo código.">
              <Selecao id="vila-retira" value={x.autorizado || ""} onChange={(ev) => { const r = autorizarRetirada(id, ev.target.value); setErro(r); if (!r) toast(ev.target.value ? "A portaria já sabe" : "Só você retira") }}>
                <option value="">Só eu</option>
                {[...FAMILIA_VILA.filter((p) => p.idade >= 18).map((p) => p.nome), ...v.frequentes.map((f) => f.nome)].map((n) => <option key={n}>{n}</option>)}
              </Selecao>
            </Campo>
            {erroFolha(erro)}
            <Botao cheio tamanho="g" icone="share" onClick={() => enviar(`Encomenda na portaria da ${VILA.nome}\n${x.tipo}, ${x.onde.toLowerCase()}\nCódigo de retirada: ${x.codigo}`, x.codigo)}>Enviar código</Botao>
          </>
        ) : (
          <>
            <Dado icone="check_circle">{x.quem} retirou em {dataCheia(x.saiu || x.chegou)}</Dado>
            <p className="text-corpo-p leading-5 text-muted-foreground">Algo errado? Conte para a administração.</p>
            <Botao cheio variante="tonal" onClick={() => abrirFolha({ tipo: "vila", qual: "pedir", id: "Outro assunto" })}>Falar com a administração</Botao>
          </>
        )}
      </div>
    </>
  )
}

/* ---------- Aviso ---------- */
function DetalheAviso({ id }: { id: string }) {
  const { v } = useVila()
  const [erro, setErro] = React.useState("")
  const a = avisosDaVila(v).find((x) => x.id === id)
  const existe = !!a
  React.useEffect(() => { if (existe) lerAvisoVila(id) }, [id, existe])
  if (!a) return <Sumiu titulo="Aviso" />
  const ok = v.confirmados.includes(id)
  return (
    <>
      <FolhaCabecalho titulo={a.titulo} descricao={diaCurto(a.data)} />
      <Lugar foto={FOTO[a.foto]} />
      <div className={dentro}>
        <p className="text-corpo-g leading-7">{a.texto}</p>
        {a.confirma && (ok ? <Dado icone="check_circle">A administração sabe que a sua casa leu.</Dado> : (
          <>
            {erroFolha(erro)}
            <Botao cheio tamanho="g" onClick={() => { const r = confirmarAviso(id); setErro(r); if (!r) toast.success("Leitura confirmada") }}>Confirmar que li</Botao>
          </>
        ))}
      </div>
    </>
  )
}

/* ---------- Reserva ---------- */
function Revisar({ id }: { id: string }) {
  const [espaco, data, ini] = id.split("/")
  const x = espacoDaVila(espaco)
  const [erro, setErro] = React.useState("")
  const [feita, setFeita] = React.useState(false)
  const fim = x.faixas.find((f) => f[0] === ini)?.[1] || ini
  if (feita)
    return (
      <>
        <FolhaCabecalho titulo={x.aprova ? "Pedido enviado" : "Reserva confirmada"} />
        <Estado tipo="sucesso" className="pt-4 pb-6" titulo={x.nome} descricao={`${diaLongo(data)}, ${periodo(ini, fim)}. ${x.aprova ? "Falta a administração confirmar." : "O horário é da sua casa."}`} />
        <div className="grid gap-2 px-6">
          <Botao cheio tamanho="g" onClick={() => { fecharFolha(); const t = ler().pilha.at(-1); if (t?.tipo === "vila" && t.id === "espaco") voltar() }}>Pronto</Botao>
          <Botao cheio variante="texto" icone="group_add" onClick={() => abrirFolha({ tipo: "vila", qual: "liberar" })}>Vai receber gente? Liberar entrada</Botao>
        </div>
      </>
    )
  return (
    <>
      <FolhaCabecalho titulo="Confira a reserva" />
      <Lugar foto={FOTO[x.id]} />
      <div className={dentro}>
        <div className="grid gap-3">
          <Dado icone="location_on">{x.nome}</Dado>
          <Dado icone="calendar_month">{diaLongo(data)}</Dado>
          <Dado icone="schedule">{periodo(ini, fim)}</Dado>
        </div>
        <p className="text-corpo-p leading-5 text-muted-foreground">Deixe o lugar limpo ao sair. O silêncio da vila começa às 22h.</p>
        {erroFolha(erro)}
        <Botao cheio tamanho="g" onClick={() => { const r = reservarNaVila(espaco, data, ini); if ("erro" in r) setErro(r.erro); else setFeita(true) }}>{x.aprova ? "Enviar pedido" : "Confirmar reserva"}</Botao>
      </div>
    </>
  )
}
function DetalheReserva({ id }: { id: string }) {
  const { v } = useVila()
  const [erro, setErro] = React.useState("")
  const r = v.reservas.find((x) => x.id === id)
  if (!r) return <Sumiu titulo="Reserva" />
  return (
    <>
      <FolhaCabecalho titulo={espacoDaVila(r.espaco).nome} />
      <Lugar foto={FOTO[r.espaco]} />
      <div className={dentro}>
        <span><EstadoReserva r={r} /></span>
        <div className="grid gap-3">
          <Dado icone="calendar_month">{diaLongo(r.data)}</Dado>
          <Dado icone="schedule">{periodo(r.ini, r.fim)}</Dado>
        </div>
        {r.estado !== "cancelada" && !passou(r) && (
          <div className="grid gap-2">
            <Botao cheio tamanho="g" icone="group_add" onClick={() => abrirFolha({ tipo: "vila", qual: "liberar" })}>Liberar convidados</Botao>
            <Botao cheio variante="texto" className="text-destructive" onClick={() => { const x = cancelarReservaVila(id); if (x) setErro(x); else fecharFolha() }}>Cancelar reserva</Botao>
            {erroFolha(erro)}
          </div>
        )}
      </div>
    </>
  )
}

/* ---------- Administração ---------- */
function Pedir({ id }: { id: string }) {
  const [assunto, setAssunto] = React.useState(ASSUNTOS_VILA.includes(id) ? id : "")
  const [texto, setTexto] = React.useState("")
  const [foto, setFoto] = React.useState<string>()
  const [ocupado, setOcupado] = React.useState(false)
  const [erros, setErros] = React.useState<{ assunto?: string; texto?: string }>({})
  const dica: Record<string, string> = { "Conserto na casa": "O que quebrou e em qual cômodo", Mudança: "Data, horário e tamanho do caminhão", "Vistoria da casa": "Chegada ou saída, e a melhor data" }
  return (
    <>
      <FolhaCabecalho titulo="Pedir à administração" descricao="Você acompanha cada passo pelo aplicativo." />
      <form
        noValidate
        className={dentro}
        onSubmit={(ev) => {
          ev.preventDefault()
          const f = { assunto: assunto ? undefined : "Escolha o assunto.", texto: texto.trim().length < 10 ? "Conte um pouco mais, para a administração entender." : undefined }
          setErros(f)
          if (f.assunto || f.texto) return document.getElementById(f.assunto ? "vila-assunto" : "vila-texto")?.focus()
          const semRede = ler().offline
          abrirChamado(assunto, texto.trim(), foto)
          const t = ler().pilha.at(-1)
          fecharFolha()
          toast(semRede ? "Sai quando a internet voltar" : "Pedido enviado")
          if (!(t?.tipo === "vila" && t.id === "pedidos")) abrirVila("pedidos")
        }}
      >
        <Campo id="vila-assunto" rotulo="Assunto" erro={erros.assunto}>
          <Selecao id="vila-assunto" value={assunto} aria-invalid={!!erros.assunto} onChange={(ev) => { setAssunto(ev.target.value); setErros({}) }}>
            <option value="" disabled>Escolha</option>
            {ASSUNTOS_VILA.map((a) => <option key={a}>{a}</option>)}
          </Selecao>
        </Campo>
        <Campo id="vila-texto" rotulo="O que aconteceu?" erro={erros.texto}>
          <AreaDeTexto id="vila-texto" cresce value={texto} maxLength={1000} placeholder={dica[assunto] || "Conte com as suas palavras"} aria-invalid={!!erros.texto} onChange={(ev) => { setTexto(ev.target.value); setErros({}) }} />
        </Campo>
        <CampoFoto foto={foto} onChange={setFoto} ocupado={ocupado} setOcupado={setOcupado} />
        <Botao type="submit" cheio tamanho="g" icone="send" disabled={ocupado}>Enviar</Botao>
      </form>
    </>
  )
}
function Pedido({ id }: { id: string }) {
  const { e, v } = useVila()
  const c = v.chamados.find((x) => x.id === id)
  if (!c) return <Sumiu titulo="Pedido" />
  return (
    <>
      <FolhaCabecalho titulo={c.assunto} descricao={`Protocolo ${c.protocolo}. Enviado em ${quando(c.em)}.`} />
      <div className={dentro}>
        <p className="text-corpo-g leading-7 whitespace-pre-wrap [overflow-wrap:anywhere]">{c.texto}</p>
        {c.foto && <img src={c.foto} alt="Foto que você enviou" className="max-h-72 w-full rounded-folha object-cover" />}
        {e.fila.has(id) ? <span><SeloFila /></span> : (
          <ol aria-label="Andamento">
            {ETAPAS.map((t, i) => {
              const feito = i <= c.etapa
              return (
                <li key={t} aria-current={i === c.etapa ? "step" : undefined} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < 2 && <span aria-hidden="true" className={cn("absolute top-8 bottom-0 left-[15px] w-0.5", i < c.etapa ? "bg-primary" : "bg-linha")} />}
                  <span className={cn("grid size-8 flex-none place-items-center rounded-pilula", feito ? "bg-primary text-primary-foreground" : "shadow-[inset_0_0_0_2px_var(--linha)]")}>{feito && <Icon name="check" className="text-subtitulo" />}</span>
                  <span className={cn("pt-1 text-corpo leading-6", feito ? "font-semibold" : "text-muted-foreground")}>{t}</span>
                </li>
              )
            })}
          </ol>
        )}
        {c.resposta && (
          <section className="rounded-folha bg-secondary p-4 text-secondary-foreground">
            <h3 className="text-corpo-p leading-5 font-semibold">Resposta da administração</h3>
            <p className="mt-1 text-corpo leading-6">{c.resposta}</p>
          </section>
        )}
      </div>
    </>
  )
}
function Doc({ id }: { id: string }) {
  const d = DOCUMENTOS.find((x) => x.id === id)
  if (!d) return <Sumiu titulo="Documento" />
  return (
    <>
      <FolhaCabecalho titulo={d.titulo} />
      <dl className={dentro}>
        {d.partes.map(([t, x]) => <div key={t}><dt className="text-corpo leading-6 font-semibold">{t}</dt><dd className="text-corpo leading-6 text-muted-foreground">{x}</dd></div>)}
      </dl>
    </>
  )
}

/* ---------- Casa ---------- */
function Novo({ titulo, a, b, exemploA, exemploB, maiuscula, salvar }: { titulo: string; a: string; b: string; exemploA: string; exemploB: string; maiuscula?: boolean; salvar: (a: string, b: string) => void }) {
  const [x, setX] = React.useState("")
  const [y, setY] = React.useState("")
  const [erro, setErro] = React.useState("")
  return (
    <>
      <FolhaCabecalho titulo={titulo} />
      <form noValidate className={dentro} onSubmit={(ev) => { ev.preventDefault(); if (!limpo(x) || !limpo(y)) return setErro("Preencha os dois campos."); salvar(limpo(x), limpo(y)); fecharFolha() }}>
        <Campo id="vila-a" rotulo={a}><Entrada id="vila-a" value={x} maxLength={30} autoComplete="off" placeholder={exemploA} onChange={(ev) => { setX(ev.target.value); setErro("") }} /></Campo>
        <Campo id="vila-b" rotulo={b}><Entrada id="vila-b" value={y} maxLength={maiuscula ? 8 : 30} autoComplete="off" placeholder={exemploB} onChange={(ev) => { setY(maiuscula ? ev.target.value.toUpperCase() : ev.target.value); setErro("") }} /></Campo>
        {erroFolha(erro)}
        <Botao type="submit" cheio tamanho="g">Incluir</Botao>
      </form>
    </>
  )
}
const NovoVeiculo = () => <Novo titulo="Incluir carro ou moto" a="Qual é?" b="Placa" exemploA="Carro prata, moto preta" exemploB="ABC1D23" maiuscula salvar={(nome, placa) => porNaCasa({ veiculo: { nome, placa } })} />
const NovoAnimal = () => <Novo titulo="Incluir animal" a="Nome" b="Que animal é?" exemploA="Thor" exemploB="Cachorro, gato" salvar={(nome, tipo) => porNaCasa({ animal: { nome, tipo } })} />
