import * as React from "react"
import { AreaDeTexto, Botao, BotaoIcone, Campo, CampoFoto, Checkbox, Confirmacao, Entrada, Estado, FolhaCabecalho, GrupoEscolha, Icon, LinhaEscolha, Radio, RadioGrupo, Selecao, SeloFila, contar, toast } from "@/ds"
import { abrirClube, abrirFolha, fecharFolha, ler, useEstado, voltar, type FolhaDoClube } from "@/app/store"
import { abrirJogo, cancelarConvite, cancelarReserva, convidar, entrarNoJogo, escolherClube, inscrever, irAoEvento, lerAviso, mandarMensagem, meusClubes, pedirEntrada, pedirNaCantina, porNoPedido, pedirRenovacao, reservar, sairDaTurma, sairDoJogo } from "@/app/clube"
import {
  CARDAPIO, CATEGORIAS, JOGAVEIS, REGRAS, faltamNoJogo, horariosDe, jogosDe, totalDe, avisosDe, clubeDe, dataCheia, diaCurto, diaLongo, espacoDe, eventosDe, hojeE, nomeDoMes, passou, periodo, podeCancelar, podeUsar, recusaIdade,
  restam, somaDias, turmaDe, vagasDaTurma, vagasDoEvento, vale, type NovaReserva,
} from "@/data/clube"
import { copiar } from "@/lib/copiar"
import { FAMILIA, quando } from "./gente"
import { LUGAR_DA_TURMA, LUGAR_DO_EVENTO, lugarDoEspaco } from "./arte"
import { EstadoPedido } from "./cantina"
import { Codigo, EtiquetaReserva, useClube, Marca, Vagas } from "./pecas"

const corpo = "sem-barra min-h-0 overflow-y-auto overscroll-contain pb-[max(20px,env(safe-area-inset-bottom))]"
const dentro = "grid gap-5 px-6 pt-3"

export function FolhaClube({ f }: { f: FolhaDoClube }) {
  if (f.qual === "revisar") return <Revisar nova={f.nova} />
  const id = f.id || ""
  switch (f.qual) {
    case "escolher": return <Escolher />
    case "reserva": return <DetalheReserva id={id} />
    case "convidar": return <Convidar ligado={id} />
    case "convite": return <DetalheConvite id={id} />
    case "evento": return <DetalheEvento id={id} />
    case "turma": return <DetalheTurma id={id} />
    case "aviso": return <DetalheAviso id={id} />
    case "renovar": return <Renovar />
    case "mensagem": return <Mensagem assunto={id} />
    case "protocolo": return <Protocolo id={id} />
    case "pedir": return <Pedir id={id} />
    case "jogo": return <DetalheJogo id={id} />
    case "abrir-jogo": return <AbrirJogo id={id} />
    case "pedido": return id ? <PedidoFeito id={id} /> : <FecharPedido />
  }
}
const Erro = ({ children }: { children: string }) => (children ? <p role="alert" className="text-corpo-p leading-5 text-destructive">{children}</p> : null)
function Dado({ icone, children }: { icone: string; children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-3 text-corpo leading-6">
      <Icon name={icone} className="flex-none text-primary" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </p>
  )
}

const Lugar = ({ foto }: { foto: string }) => <img src={foto} alt="" draggable={false} className="mx-6 mt-2 block h-40 w-[calc(100%-3rem)] rounded-folha object-cover" />
const naTelaDoEspaco = () => {
  const t = ler().pilha.at(-1)
  return t?.tipo === "clube" && t.id === "espaco"
}

function Escolher() {
  const e = useEstado()
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo="Qual clube?" />
      <div className="px-4 pt-2">
        <GrupoEscolha>
          {meusClubes(e).map((v) => (
            <LinhaEscolha
              key={v.clube}
              icone="pool"
              titulo={clubeDe(v.clube).nome}
              descricao={`${clubeDe(v.clube).cidade}. ${podeUsar(v) ? "Associação ativa" : "Associação vencida"}`}
              onClick={() => {
                const jaDentro = ler().pilha.at(-1)?.tipo === "clube"
                escolherClube(v.clube)
                fecharFolha()
                if (!jaDentro) abrirClube("inicio")
              }}
            />
          ))}
        </GrupoEscolha>
      </div>
    </div>
  )
}

/* ---------- Reserva ---------- */
function Revisar({ nova }: { nova: NovaReserva }) {
  const [erro, setErro] = React.useState("")
  const [feita, setFeita] = React.useState("")
  const x = espacoDe(nova.espaco)
  if (feita)
    return (
      <div className={corpo}>
        <FolhaCabecalho titulo={x.aprova ? "Pedido enviado" : "Reserva confirmada"} />
        <Estado tipo="sucesso" className="pt-4 pb-6" titulo={x.nome} descricao={`${diaLongo(nova.data)}, ${periodo(nova.ini, nova.fim)}. ${x.aprova ? "Falta o clube confirmar. Você acompanha em Minhas reservas." : "O horário é seu."}`} />
        <div className="grid gap-2 px-6">
          <Botao cheio tamanho="g" icone="group_add" onClick={() => abrirFolha({ tipo: "clube", qual: "convidar", id: "r:" + feita })}>Convidar pessoas</Botao>
          {!x.aprova && JOGAVEIS.includes(x.id) && <Botao cheio variante="tonal" icone="groups" onClick={() => abrirFolha({ tipo: "clube", qual: "abrir-jogo", id: feita })}>Falta gente? Abrir o jogo</Botao>}
          <Botao cheio variante="texto" onClick={() => { fecharFolha(); if (naTelaDoEspaco()) voltar() }}>Pronto</Botao>
        </div>
      </div>
    )
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo="Confira a reserva" />
      <Lugar foto={lugarDoEspaco(nova.espaco)} />
      <div className={dentro}>
        <div className="grid gap-3">
          <Dado icone={x.icone}>{x.nome}</Dado>
          <Dado icone="calendar_month">{diaLongo(nova.data)}</Dado>
          <Dado icone="schedule">{periodo(nova.ini, nova.fim)}</Dado>
          <Dado icone="group">{contar(nova.pessoas, "pessoa", "pessoas")}</Dado>
        </div>
        <p className="text-corpo-p leading-5 text-muted-foreground">{x.aprova ? "O clube precisa confirmar este espaço. " : ""}Você pode cancelar até {REGRAS.horasCancelar} horas antes.</p>
        <Erro>{erro}</Erro>
        <Botao
          cheio
          tamanho="g"
          onClick={() => {
            const r = reservar(nova)
            if ("erro" in r) setErro(r.erro)
            else setFeita(r.id)
          }}
        >
          {x.aprova ? "Enviar pedido" : "Confirmar reserva"}
        </Botao>
      </div>
    </div>
  )
}
function DetalheReserva({ id }: { id: string }) {
  const { d, clube, pode } = useClube()
  const [perguntando, perguntar] = React.useState(false)
  const [erro, setErro] = React.useState("")
  const r = d.reservas.find((x) => x.id === id)
  if (!r) return <Sumiu titulo="Reserva" />
  const x = espacoDe(r.espaco)
  const futura = vale(r) && !passou(r)
  const aberta = d.abertas[id]
  /* mesmo espaço e horário, uma semana depois do que passou */
  let volta = somaDias(r.data, 7)
  while (volta < hojeE()) volta = somaDias(volta, 7)
  const repete = !futura && pode && horariosDe(d, clube.id, r.espaco, volta).some((h) => h.ini === r.ini && h.estado === "livre")
  const convidados = d.convites.filter((c) => c.estado === "ativo" && c.ligado === "r:" + id)
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={x.nome} />
      <Lugar foto={lugarDoEspaco(r.espaco)} />
      <div className={dentro}>
        {(futura || !vale(r)) && <span><EtiquetaReserva r={r} /></span>}
        <div className="grid gap-3">
          <Dado icone="calendar_month">{diaLongo(r.data)}</Dado>
          <Dado icone="schedule">{periodo(r.ini, r.fim)}</Dado>
          <Dado icone="group">{contar(r.pessoas, "pessoa", "pessoas")}</Dado>
          {aberta && <Dado icone="groups">{aberta.vieram >= aberta.faltam ? "Jogo completo" : `Jogo aberto: ${aberta.faltam - aberta.vieram === 1 ? "falta 1 pessoa" : `faltam ${aberta.faltam - aberta.vieram} pessoas`}`}</Dado>}
          {convidados.length > 0 && <Dado icone="group_add">Convidados: {convidados.map((c) => c.nome).join(", ")}</Dado>}
        </div>
        {futura && (
          <div className="grid gap-2">
            {pode && <Botao cheio tamanho="g" icone="group_add" onClick={() => abrirFolha({ tipo: "clube", qual: "convidar", id: "r:" + id })}>Convidar pessoas</Botao>}
            {pode && r.estado === "confirmada" && JOGAVEIS.includes(r.espaco) && (
              <Botao cheio variante="tonal" icone="groups" onClick={() => abrirFolha({ tipo: "clube", qual: "abrir-jogo", id })}>{aberta ? "Ver o jogo aberto" : "Falta gente? Abrir o jogo"}</Botao>
            )}
            {podeCancelar(r) ? (
              <Botao cheio variante="texto" className="text-destructive" onClick={() => perguntar(true)}>Cancelar reserva</Botao>
            ) : (
              <>
                <p className="text-corpo-p leading-5 text-muted-foreground">Faltam menos de {REGRAS.horasCancelar} horas. Para cancelar, fale com o clube.</p>
                <Botao cheio variante="tonal" onClick={() => abrirFolha({ tipo: "clube", qual: "mensagem", id: "Reservas" })}>Falar com o clube</Botao>
              </>
            )}
            <Erro>{erro}</Erro>
          </div>
        )}
        {repete && (
          <Botao cheio tamanho="g" icone="refresh" onClick={() => abrirFolha({ tipo: "clube", qual: "revisar", nova: { espaco: r.espaco, data: volta, ini: r.ini, fim: r.fim, pessoas: r.pessoas } })}>
            Repetir em {diaCurto(volta).toLowerCase()}
          </Botao>
        )}
      </div>
      <Confirmacao
        aberta={perguntando}
        alterar={perguntar}
        titulo="Cancelar esta reserva?"
        detalhe={`O horário fica livre para outra pessoa.${convidados.length ? ` ${contar(convidados.length, "convite cai", "convites caem")} junto.` : ""}`}
        aceitar="Cancelar reserva"
        manter="Manter"
        executar={() => {
          const recusa = cancelarReserva(id)
          if (recusa) setErro(recusa)
          else fecharFolha()
        }}
      />
    </div>
  )
}

/* ---------- Convite ---------- */
function Convidar({ ligado }: { ligado: string }) {
  const { v, d, clube } = useClube()
  const hoje = hojeE()
  const reservas = d.reservas.filter((r) => vale(r) && !passou(r))
  const eventos = eventosDe(d, clube.id).filter((x) => d.presencas[x.id]?.length && !passou(x))
  const opcoes = [
    ...reservas.map((r) => ({ id: "r:" + r.id, data: r.data, nome: `${espacoDe(r.espaco).nome}, ${diaCurto(r.data).toLowerCase()}` })),
    ...eventos.map((x) => ({ id: "e:" + x.id, data: x.data, nome: `${x.nome}, ${diaCurto(x.data).toLowerCase()}` })),
  ]
  const [nome, setNome] = React.useState("")
  const [lista, setLista] = React.useState<string[]>([])
  const [para, setPara] = React.useState(opcoes.some((o) => o.id === ligado) ? ligado : "")
  const [dia, setDia] = React.useState(hoje)
  const [erros, setErros] = React.useState<{ nome?: string; geral?: string }>({})
  const data = opcoes.find((o) => o.id === para)?.data || dia
  const sobra = v ? restam(d, v, data) : 0
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo="Novo convite" descricao={v && podeUsar(v) ? (sobra ? `Você tem ${contar(sobra, "convite", "convites")} para ${nomeDoMes(data)}.` : undefined) : undefined} />
      <form
        noValidate
        className={dentro}
        onSubmit={(ev) => {
          ev.preventDefault()
          const n = nome.trim().replace(/\s+/g, " ")
          if (n.length < 3 && (n || !lista.length)) {
            setErros({ nome: "Escreva o nome da pessoa." })
            document.getElementById("convite-nome")?.focus()
            return
          }
          /* cada pessoa recebe o próprio código; quem não couber na cota fica na lista */
          const todos = n ? [...lista, n] : lista
          let ultimo = ""
          for (const [i, um] of todos.entries()) {
            const r = convidar({ nome: um, data, ligado: para })
            if ("erro" in r) {
              setLista(todos.slice(i))
              setNome("")
              return setErros({ geral: i ? `${contar(i, "convite criado", "convites criados")}. ${r.erro}` : r.erro })
            }
            ultimo = r.id
          }
          if (todos.length === 1) return abrirFolha({ tipo: "clube", qual: "convite", id: ultimo })
          const naTela = ler().pilha.at(-1)
          fecharFolha()
          toast.success(`${todos.length} convites criados`)
          if (naTela?.tipo === "clube" && naTela.id !== "convidar") abrirClube("convidar")
        }}
      >
        <Campo id="convite-nome" rotulo="Nome do convidado" erro={erros.nome}>
          <Entrada id="convite-nome" value={nome} maxLength={60} autoComplete="off" autoCapitalize="words" enterKeyHint="done" placeholder="Nome e sobrenome" aria-invalid={!!erros.nome} onChange={(ev) => { setNome(ev.target.value); setErros({}) }} />
        </Campo>
        {lista.length > 0 && (
          <ul aria-label="Pessoas no convite" className="-mt-2 divide-y divide-linha">
            {lista.map((n, i) => (
              <li key={i} className="flex min-h-12 items-center gap-2 text-corpo">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{n}</span>
                <BotaoIcone icone="close" rotulo={`Tirar ${n}`} onClick={() => setLista(lista.filter((_, j) => j !== i))} />
              </li>
            ))}
          </ul>
        )}
        {nome.trim().length > 2 && sobra > lista.length + 1 && (
          <Botao variante="tonal" icone="add" className="-mt-2 justify-self-start" onClick={() => { setLista([...lista, nome.trim().replace(/\s+/g, " ")]); setNome(""); document.getElementById("convite-nome")?.focus() }}>Mais uma pessoa</Botao>
        )}
        {opcoes.length > 0 && (
          <Campo id="convite-para" rotulo="Para quê?">
            <Selecao id="convite-para" value={para} onChange={(ev) => { setPara(ev.target.value); setErros({}) }}>
              <option value="">Visitar o clube</option>
              {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </Selecao>
          </Campo>
        )}
        {!para && (
          <Campo id="convite-dia" rotulo="Dia da visita">
            <Entrada id="convite-dia" type="date" value={dia} min={hoje} max={somaDias(hoje, REGRAS.diasAntes)} onChange={(ev) => { if (ev.target.value) setDia(ev.target.value); setErros({}) }} />
          </Campo>
        )}
        {!sobra && (
          <div className="rounded-folha bg-destructive/10 p-4" role="status">
            <p className="text-corpo leading-6 font-semibold">Seus convites de {nomeDoMes(data)} acabaram</p>
            <p className="mt-0.5 text-corpo-p leading-5">Escolha um dia de outro mês, ou cancele um convite que não vai usar.</p>
          </div>
        )}
        <Erro>{erros.geral || ""}</Erro>
        <Botao type="submit" cheio tamanho="g" disabled={!sobra}>{lista.length + (nome.trim() ? 1 : 0) > 1 ? `Criar ${lista.length + (nome.trim() ? 1 : 0)} convites` : "Criar convite"}</Botao>
      </form>
    </div>
  )
}
function DetalheConvite({ id }: { id: string }) {
  const { d, clube } = useClube()
  const [erro, setErro] = React.useState("")
  const c = d.convites.find((x) => x.id === id)
  if (!c) return <Sumiu titulo="Convite" />
  const ativo = c.estado === "ativo" && !passou(c)
  const r = d.reservas.find((x) => "r:" + x.id === c.ligado)
  const ev = eventosDe(d, clube.id).find((x) => "e:" + x.id === c.ligado)
  const onde = r ? `${espacoDe(r.espaco).nome}, ${periodo(r.ini, r.fim)}` : ev ? `${ev.nome}, ${periodo(ev.ini, ev.fim)}` : "Visita ao clube"
  const texto = `Convite para o ${clube.nome}\n${diaLongo(c.data)}\n${onde}\nMostre este código na entrada: ${c.codigo}`
  async function enviar() {
    try {
      if (navigator.share) return await navigator.share({ text: texto })
    } catch (x) {
      if (x instanceof DOMException && x.name === "AbortError") return
    }
    if (await copiar(texto)) toast("Convite copiado. Cole na conversa.")
    else toast.error("Não deu para enviar. Anote o código: " + c!.codigo)
  }
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={c.nome} descricao={`${diaLongo(c.data)}. ${onde}.`} />
      <div className={dentro}>
        <Codigo valor={c.codigo} rotulo="Código do convite" apagado={!ativo} />
        {ativo ? (
          <div className="grid gap-2">
            <Botao cheio tamanho="g" icone="share" onClick={enviar}>Enviar convite</Botao>
            <Botao cheio variante="texto" className="text-destructive" onClick={() => { const x = cancelarConvite(id); if (x) setErro(x); else fecharFolha() }}>Cancelar convite</Botao>
            <Erro>{erro}</Erro>
          </div>
        ) : (
          <p className="text-center text-corpo leading-6 font-semibold">{c.estado === "cancelado" ? "Convite cancelado. O código não vale mais." : "Este convite já passou."}</p>
        )}
      </div>
    </div>
  )
}

/* ---------- Evento e turma ---------- */
function DetalheEvento({ id }: { id: string }) {
  const { v, d, clube, pode } = useClube()
  const x = eventosDe(d, clube.id).find((y) => y.id === id)
  const vao = d.presencas[id] || []
  const [quem, setQuem] = React.useState<string[]>(vao.length ? vao : ["eu"])
  const [erro, setErro] = React.useState("")
  if (!x) return <Sumiu titulo="Evento" />
  const vagas = vagasDoEvento(x, d)
  const lotado = vagas <= 0 && !vao.length
  const iguais = quem.length === vao.length && quem.every((q) => vao.includes(q))
  function salvar(lista: string[], aviso: string) {
    const r = irAoEvento(id, lista)
    if (r) return setErro(r)
    fecharFolha()
    toast.success(aviso)
  }
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={x.nome} />
      <Lugar foto={LUGAR_DO_EVENTO[x.id]} />
      <div className={dentro}>
        <p className="text-corpo leading-6">{x.descricao}</p>
        <div className="grid gap-3">
          <Dado icone="calendar_month">{diaLongo(x.data)}, {periodo(x.ini, x.fim)}</Dado>
          <Dado icone="location_on">{x.local}</Dado>
          <Dado icone="payments">{x.preco ? `R$ ${x.preco} por pessoa, pagos na entrada` : "Grátis"}</Dado>
          <Dado icone="group">{vagas > 0 ? contar(vagas, "vaga", "vagas") : "Lotado"}</Dado>
        </div>
        {!pode ? (
          v?.pedido ? <p className="text-corpo-p leading-5 text-muted-foreground">Quando o clube aprovar a renovação, você volta a participar.</p> : <Botao cheio tamanho="g" onClick={() => abrirFolha({ tipo: "clube", qual: "renovar" })}>Renovar para participar</Botao>
        ) : lotado ? (
          <p className="rounded-folha bg-card p-4 text-corpo leading-6">Este evento está lotado. Se alguém desistir, a vaga volta a aparecer aqui.</p>
        ) : (
          <>
            <fieldset>
              <legend className="text-corpo font-semibold">Quem vai?</legend>
              <div className="divide-y divide-linha">
                {FAMILIA.map((p) => (
                  <label key={p.id} className="flex min-h-12 items-center gap-3 text-corpo">
                    <Checkbox checked={quem.includes(p.id)} onCheckedChange={(on) => { setErro(""); setQuem((q) => (on ? [...q, p.id] : q.filter((y) => y !== p.id))) }} />
                    {p.nome}
                  </label>
                ))}
              </div>
            </fieldset>
            <Erro>{erro}</Erro>
            <div className="grid gap-2">
              <Botao cheio tamanho="g" disabled={!quem.length || iguais} onClick={() => salvar(quem, vao.length ? "Lista atualizada" : "Presença confirmada")}>{vao.length ? "Salvar quem vai" : "Participar"}</Botao>
              {vao.length > 0 && <Botao cheio variante="texto" className="text-destructive" onClick={() => salvar([], "Você desistiu do evento")}>Desistir</Botao>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
function DetalheTurma({ id }: { id: string }) {
  const { v, d, pode } = useClube()
  const [erro, setErro] = React.useState("")
  const t = turmaDe(id)
  if (!t) return <Sumiu titulo="Turma" />
  const vagas = vagasDaTurma(t, d)
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={t.nome} />
      <Lugar foto={LUGAR_DA_TURMA[t.id]} />
      <div className={dentro}>
        <div className="grid gap-3">
          <Dado icone="calendar_month">{t.dias}, {t.hora}</Dado>
          <Dado icone="location_on">{t.local}, com {t.professor}</Dado>
          <Dado icone="person">{t.publico}</Dado>
          <Dado icone="payments">{t.preco ? `R$ ${t.preco} por mês` : "Grátis"}</Dado>
          <Dado icone="group">{vagas > 0 ? contar(vagas, "vaga", "vagas") : "Turma cheia. Quem entrar vai para a lista de espera."}</Dado>
        </div>
        {!pode && (v?.pedido ? <p className="text-corpo-p leading-5 text-muted-foreground">Quando o clube aprovar a renovação, você volta a inscrever.</p> : <Botao cheio tamanho="g" onClick={() => abrirFolha({ tipo: "clube", qual: "renovar" })}>Renovar para inscrever</Botao>)}
        <div>
          <h3 className="text-corpo font-semibold">Quem vai participar?</h3>
          <ul className="divide-y divide-linha">
            {FAMILIA.map((p) => {
              const i = d.inscricoes.find((y) => y.turma === id && y.quem === p.id)
              /* a conta é sempre de um adulto */
              const recusa = recusaIdade(t, p.id === "eu" ? 18 : p.idade)
              return (
                <li key={p.id} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="min-w-0 flex-1 basis-32">
                    <b className="block text-corpo leading-6 font-semibold">{p.nome}</b>
                    {(i || recusa) && <span className="block text-corpo-p leading-5 text-muted-foreground">{i ? (i.estado === "espera" ? "Na lista de espera" : "Inscrição feita") : recusa}</span>}
                  </span>
                  {i ? (
                    <Botao variante="texto" className="text-destructive" aria-label={`Tirar ${p.nome}`} onClick={() => setErro(sairDaTurma(id, p.id))}>{i.estado === "espera" ? "Sair da espera" : "Cancelar"}</Botao>
                  ) : (
                    !recusa && pode && <Botao variante="tonal" aria-label={`${vagas > 0 ? "Inscrever" : "Pôr na espera"}: ${p.nome}`} onClick={() => setErro(inscrever(id, p.id))}>{vagas > 0 ? "Inscrever" : "Entrar na espera"}</Botao>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
        <Erro>{erro}</Erro>
      </div>
    </div>
  )
}

/* ---------- Jogos ---------- */
function DetalheJogo({ id }: { id: string }) {
  const { v, d, clube, pode } = useClube()
  const [erro, setErro] = React.useState("")
  const j = jogosDe(d, clube.id).find((x) => x.id === id)
  if (!j) return <Sumiu titulo="Jogo" />
  const dentroDele = d.jogos.includes(id)
  const faltam = faltamNoJogo(j, d)
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={j.nome} />
      <Lugar foto={lugarDoEspaco(j.espaco)} />
      <div className={dentro}>
        <div className="flex flex-wrap items-center gap-3">
          <Vagas cabem={j.cabem} vao={j.cabem - faltam} />
          <span className="text-corpo font-semibold text-primary">{faltam ? `${j.cabem - faltam} de ${j.cabem} confirmados` : "Jogo completo"}</span>
        </div>
        <div className="grid gap-3">
          <Dado icone="calendar_month">{diaLongo(j.data)}, {periodo(j.ini, j.fim)}</Dado>
          <Dado icone="location_on">{espacoDe(j.espaco).nome}</Dado>
          <Dado icone="group">{j.nivel}</Dado>
        </div>
        <p className="text-corpo-p leading-5 text-muted-foreground">Os outros sócios veem só quantas pessoas vão. Seu nome não aparece.</p>
        <Erro>{erro}</Erro>
        {!pode ? (
          v?.pedido ? <p className="text-corpo-p leading-5 text-muted-foreground">Quando o clube aprovar a renovação, você volta a jogar.</p> : <Botao cheio tamanho="g" onClick={() => abrirFolha({ tipo: "clube", qual: "renovar" })}>Renovar para jogar</Botao>
        ) : dentroDele ? (
          <Botao cheio variante="texto" className="text-destructive" onClick={() => { const r = sairDoJogo(id); if (r) setErro(r); else fecharFolha() }}>Sair do jogo</Botao>
        ) : (
          <Botao cheio tamanho="g" disabled={!faltam} onClick={() => { const r = entrarNoJogo(id); if (r) return setErro(r); fecharFolha(); toast.success("Você está no jogo") }}>{faltam ? "Entrar no jogo" : "Jogo completo"}</Botao>
        )}
      </div>
    </div>
  )
}
function AbrirJogo({ id }: { id: string }) {
  const { d } = useClube()
  const r = d.reservas.find((x) => x.id === id)
  const aberta = d.abertas[id]
  const [n, setN] = React.useState(aberta?.faltam || 2)
  const [erro, setErro] = React.useState("")
  if (!r) return <Sumiu titulo="Jogo" />
  const teto = espacoDe(r.espaco).cabem - 1
  const salvar = (q: number, aviso: string) => {
    const x = abrirJogo(id, q)
    if (x) return setErro(x)
    fecharFolha()
    toast.success(aviso)
  }
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={aberta ? "Jogo aberto" : "Abrir o jogo"} descricao={`${espacoDe(r.espaco).nome}, ${diaCurto(r.data).toLowerCase()}, ${periodo(r.ini, r.fim)}.`} />
      <div className={dentro}>
        {aberta ? (
          <div className="flex flex-wrap items-center gap-3">
            <Vagas cabem={aberta.faltam} vao={aberta.vieram} />
            <span className="text-corpo font-semibold text-primary">{contar(aberta.vieram, "sócio entrou", "sócios entraram")}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-folha bg-card p-3">
            <b className="num min-w-0 flex-1 pl-1 text-corpo leading-6 font-semibold" aria-live="polite">{n === 1 ? "Falta 1 pessoa" : `Faltam ${n} pessoas`}</b>
            <BotaoIcone variante="tonal" icone="remove" rotulo="Menos uma" disabled={n <= 1} onClick={() => setN(n - 1)} />
            <BotaoIcone variante="tonal" icone="add" rotulo="Mais uma" disabled={n >= teto} onClick={() => setN(n + 1)} />
          </div>
        )}
        <p className="text-corpo-p leading-5 text-muted-foreground">Os outros sócios veem o horário e quantos faltam. Seu nome não aparece.</p>
        <Erro>{erro}</Erro>
        {aberta ? (
          <Botao cheio variante="tonal" onClick={() => salvar(0, "Jogo fechado")}>Fechar o jogo</Botao>
        ) : (
          <Botao cheio tamanho="g" onClick={() => salvar(n, "Jogo aberto para os sócios")}>Abrir o jogo</Botao>
        )}
      </div>
    </div>
  )
}

/* ---------- Cantina ---------- */
function Itens({ itens, mudar }: { itens: Record<string, number>; mudar?: boolean }) {
  return (
    <ul className="divide-y divide-linha">
      {CARDAPIO.filter((p) => itens[p.id]).map((p) => (
        <li key={p.id} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2">
          <span className="min-w-0 flex-1 basis-32 text-corpo leading-6"><b className="num font-semibold">{itens[p.id]}</b> {p.nome}</span>
          <span className="num text-corpo font-semibold">R$ {p.preco * itens[p.id]}</span>
          {mudar && <BotaoIcone icone="close" rotulo={`Tirar ${p.nome}`} onClick={() => porNoPedido(p.id, 0)} />}
        </li>
      ))}
    </ul>
  )
}
const Total = ({ n }: { n: number }) => <p className="flex items-baseline justify-between border-t border-linha pt-3 text-subtitulo font-semibold"><span>Total</span><span className="num">R$ {n}</span></p>
function FecharPedido() {
  const { v, d, pode } = useClube()
  const [erro, setErro] = React.useState("")
  if (!Object.keys(d.carrinho).length) return <div className={corpo}><FolhaCabecalho titulo="Seu pedido" /><Estado titulo="Nada escolhido" descricao="Escolha algo no cardápio." acao="Ver cardápio" onAcao={fecharFolha} /></div>
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo="Seu pedido" descricao="Você paga no balcão, quando retirar." />
      <div className={dentro}>
        <Itens itens={d.carrinho} mudar />
        <Total n={totalDe(d.carrinho)} />
        <Erro>{erro}</Erro>
        {pode ? (
          <Botao cheio tamanho="g" onClick={() => { const r = pedirNaCantina(); if ("erro" in r) setErro(r.erro); else abrirFolha({ tipo: "clube", qual: "pedido", id: r.id }) }}>Fazer pedido</Botao>
        ) : v?.pedido ? <p className="text-corpo-p leading-5 text-muted-foreground">Quando o clube aprovar a renovação, você volta a pedir.</p> : <Botao cheio tamanho="g" onClick={() => abrirFolha({ tipo: "clube", qual: "renovar" })}>Renovar para pedir</Botao>}
      </div>
    </div>
  )
}
function PedidoFeito({ id }: { id: string }) {
  const { d } = useClube()
  const p = d.pedidos.find((x) => x.id === id)
  /* visto pronto, sai do início */
  React.useEffect(() => { if (p?.estado === "pronto") lerAviso(id) }, [id, p?.estado])
  if (!p) return <Sumiu titulo="Pedido" />
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={`Pedido ${p.numero}`} descricao="Diga este número no balcão." />
      <div className={dentro}>
        <span><EstadoPedido p={p} /></span>
        <Itens itens={p.itens} />
        <Total n={p.total} />
        <p className="text-corpo-p leading-5 text-muted-foreground">{p.estado === "pronto" ? "Seu pedido está no balcão da cantina." : "O início do clube avisa quando ficar pronto."}</p>
        <Botao cheio tamanho="g" onClick={fecharFolha}>Pronto</Botao>
      </div>
    </div>
  )
}

/* ---------- Aviso ---------- */
function DetalheAviso({ id }: { id: string }) {
  const { d, clube } = useClube()
  const a = avisosDe(d, clube.id).find((x) => x.id === id)
  React.useEffect(() => { if (a) lerAviso(id) }, [id, a])
  if (!a) return <Sumiu titulo="Aviso" />
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={a.titulo} descricao={diaCurto(a.data)} />
      <p className="px-6 pt-2 pb-4 text-corpo-g leading-7">{a.texto}</p>
    </div>
  )
}

/* ---------- Vínculo ---------- */
function EscolhaCategoria({ valor, trocar }: { valor: string; trocar: (v: string) => void }) {
  return (
    <div>
      <p id="clube-categoria" className="text-corpo font-semibold">Qual é a sua categoria?</p>
      <RadioGrupo aria-labelledby="clube-categoria" value={valor} onValueChange={(v) => trocar(String(v))} className="gap-0 divide-y divide-linha">
        {CATEGORIAS.map((c) => (
          <label key={c.id} className="flex min-h-14 items-center gap-3 py-1 text-corpo">
            <Radio value={c.id} />
            <span className="min-w-0">
              {c.nome}
              <span className="block text-corpo-p leading-5 text-muted-foreground">{c.convites} convites por mês</span>
            </span>
          </label>
        ))}
      </RadioGrupo>
    </div>
  )
}
function Renovar() {
  const { v, clube } = useClube()
  const [cat, setCat] = React.useState(v?.categoria || "ativa")
  const [erro, setErro] = React.useState("")
  if (!v) return <Sumiu titulo="Renovar associação" />
  if (v.pedido)
    return (
      <div className={corpo}>
        <FolhaCabecalho titulo="Renovação enviada" />
        <Estado tipo="sucesso" className="pt-4 pb-6" titulo="Em análise" descricao={`O ${clube.nome} vai conferir seu pedido. Protocolo ${v.pedido.protocolo}.`} />
        <div className="px-6"><Botao cheio tamanho="g" onClick={fecharFolha}>Pronto</Botao></div>
      </div>
    )
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo="Renovar associação" descricao={`${clube.nome}. ${podeUsar(v) ? "Vale até" : "Venceu em"} ${dataCheia(v.validade)}.`} />
      <div className={dentro}>
        <EscolhaCategoria valor={cat} trocar={setCat} />
        {cat !== v.categoria && <p className="text-corpo-p leading-5 text-muted-foreground">O clube pode pedir um documento para mudar de categoria.</p>}
        <Erro>{erro}</Erro>
        <Botao cheio tamanho="g" onClick={() => setErro(pedirRenovacao(cat))}>Enviar pedido</Botao>
      </div>
    </div>
  )
}
function Pedir({ id }: { id: string }) {
  const e = useEstado()
  const c = clubeDe(id)
  const [cat, setCat] = React.useState("")
  const [erro, setErro] = React.useState("")
  const p = e.clube.vinculos.find((v) => v.clube === id)
  if (p)
    return (
      <div className={corpo}>
        <FolhaCabecalho titulo="Pedido enviado" />
        <Estado tipo="sucesso" className="pt-4 pb-6" titulo="Em análise" descricao={`O ${c.nome} vai conferir seu pedido. Quando aprovar, ele aparece no Explorar.${p.pedido ? ` Protocolo ${p.pedido.protocolo}.` : ""}`} />
        <div className="px-6"><Botao cheio tamanho="g" onClick={fecharFolha}>Pronto</Botao></div>
      </div>
    )
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={c.nome} descricao={`${c.cidade}. ${c.descricao}`} />
      <div className={dentro}>
        <EscolhaCategoria valor={cat} trocar={(x) => { setCat(x); setErro("") }} />
        <p className="text-corpo-p leading-5 text-muted-foreground">O clube recebe seu nome e a categoria. Mais nada do seu perfil.</p>
        <Erro>{erro}</Erro>
        <Botao cheio tamanho="g" onClick={() => setErro(cat ? pedirEntrada(id, cat) : "Escolha a sua categoria.")}>Enviar pedido</Botao>
      </div>
    </div>
  )
}

/* ---------- Mensagem ao clube ---------- */
const ASSUNTOS = ["Reservas", "Associação e pagamento", "Família e dependentes", "Algo quebrado no clube", "Outro assunto"]
function Mensagem({ assunto: inicial }: { assunto: string }) {
  const [assunto, setAssunto] = React.useState(ASSUNTOS.includes(inicial) ? inicial : "")
  const [texto, setTexto] = React.useState("")
  const [foto, setFoto] = React.useState<string>()
  const [ocupado, setOcupado] = React.useState(false)
  const [erros, setErros] = React.useState<{ assunto?: string; texto?: string }>({})
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo="Falar com o clube" descricao="A resposta aparece aqui, junto da mensagem." />
      <form
        noValidate
        className={dentro}
        onSubmit={(ev) => {
          ev.preventDefault()
          const faltas = { assunto: assunto ? undefined : "Escolha o assunto.", texto: texto.trim().length < 10 ? "Conte um pouco mais, para o clube entender." : undefined }
          setErros(faltas)
          if (faltas.assunto || faltas.texto) return document.getElementById(faltas.assunto ? "msg-assunto" : "msg-texto")?.focus()
          const semRede = ler().offline
          mandarMensagem(assunto, texto.trim(), foto)
          const naTela = ler().pilha.at(-1)
          fecharFolha()
          toast(semRede ? "Sai quando a internet voltar" : "Mensagem enviada")
          if (naTela?.tipo === "clube" && naTela.id !== "falar") abrirClube("falar")
        }}
      >
        <Campo id="msg-assunto" rotulo="Assunto" erro={erros.assunto}>
          <Selecao id="msg-assunto" value={assunto} aria-invalid={!!erros.assunto} onChange={(ev) => { setAssunto(ev.target.value); setErros({}) }}>
            <option value="" disabled>Escolha</option>
            {ASSUNTOS.map((a) => <option key={a}>{a}</option>)}
          </Selecao>
        </Campo>
        <Campo id="msg-texto" rotulo="Mensagem" ajuda="Não escreva senha nem CPF." erro={erros.texto}>
          <AreaDeTexto id="msg-texto" cresce value={texto} maxLength={1000} placeholder="Conte com as suas palavras" aria-invalid={!!erros.texto} aria-describedby="msg-texto-ajuda" onChange={(ev) => { setTexto(ev.target.value); setErros({}) }} />
        </Campo>
        <CampoFoto foto={foto} onChange={setFoto} ocupado={ocupado} setOcupado={setOcupado} />
        <Botao type="submit" cheio tamanho="g" icone="send" disabled={ocupado}>Enviar</Botao>
      </form>
    </div>
  )
}
function Protocolo({ id }: { id: string }) {
  const { e, d } = useClube()
  const m = d.mensagens.find((x) => x.id === id)
  if (!m) return <Sumiu titulo="Mensagem" />
  return (
    <div className={corpo}>
      <FolhaCabecalho titulo={m.assunto} descricao={`Protocolo ${m.protocolo}. Enviada em ${quando(m.em)}.`} />
      <div className={dentro}>
        <p className="text-corpo-g leading-7 whitespace-pre-wrap [overflow-wrap:anywhere]">{m.texto}</p>
        {m.foto && <img src={m.foto} alt="Foto que você enviou" className="max-h-72 w-full rounded-folha object-cover" />}
        {m.resposta ? (
          <section className="rounded-folha bg-secondary p-4 text-secondary-foreground">
            <h3 className="text-corpo-p leading-5 font-semibold">Resposta do clube</h3>
            <p className="mt-1 text-corpo leading-6">{m.resposta}</p>
          </section>
        ) : (
          <span>{e.fila.has(id) ? <SeloFila /> : <Marca tom="ceu" icone="schedule">Esperando resposta</Marca>}</span>
        )}
      </div>
    </div>
  )
}
const Sumiu = ({ titulo }: { titulo: string }) => (
  <div className={corpo}>
    <FolhaCabecalho titulo={titulo} />
    <Estado titulo="Não está mais aqui" descricao="Pode ter sido cancelado." acao="Fechar" onAcao={fecharFolha} />
  </div>
)
