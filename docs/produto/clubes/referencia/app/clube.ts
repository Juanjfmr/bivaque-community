import { toast } from "sonner"
import {
  clubeDe, codigoNovo, dadosNovos, eventosDe, hojeE, podeCancelar, podeUsar, protocoloNovo, recusaConvite, recusaIdade, recusaReserva, somaDias, turmaDe,
  espacoDe, faltamNoJogo, jogosDe, passou, totalDe, vagasDaTurma, vagasDoEvento, DEPENDENTES, type Convite, type DadosClube, type NovaReserva, type Vinculo,
} from "@/data/clube"
import { aviso, enfileirar, ler, mudar, nivel, type Estado } from "./store"

/* Ações da área do clube. Toda ação confere a regra de novo na hora de valer, também ao desfazer.
   As que disputam vaga ou horário precisam de internet; mensagem ao clube espera na fila. */
export const vinculoDe = (e: Estado): Vinculo | undefined => e.clube.vinculos.find((v) => v.clube === e.clube.atual)
export const meusClubes = (e: Estado) => (nivel(e) < 2 ? [] : e.clube.vinculos.filter((v) => v.estado === "ativo"))
const VAZIO = dadosNovos()
export const dadosDe = (e: Estado): DadosClube => ({ ...VAZIO, ...e.clube.dados[e.clube.atual] })
export const SEM_REDE = "Você está sem internet. Tente de novo quando ela voltar."

function gravar(clube: string, f: (d: DadosClube) => Partial<DadosClube>) {
  mudar((x) => {
    const d = { ...dadosNovos(), ...x.clube.dados[clube] }
    x.clube = { ...x.clube, dados: { ...x.clube.dados, [clube]: { ...d, ...f(d) } } }
  })
}
const vinculos = (f: (v: Vinculo) => Vinculo) =>
  mudar((x) => {
    x.clube = { ...x.clube, vinculos: x.clube.vinculos.map(f) }
  })
export const escolherClube = (id: string) =>
  mudar((x) => {
    x.clube = { ...x.clube, atual: id }
  })

export function reservar(n: NovaReserva): { erro: string } | { id: string } {
  const e = ler()
  if (e.offline) return { erro: SEM_REDE }
  const erro = recusaReserva(dadosDe(e), vinculoDe(e), n)
  if (erro) return { erro }
  const id = "r-" + Date.now()
  gravar(e.clube.atual, (d) => ({ reservas: [...d.reservas, { ...n, id, estado: espacoDe(n.espaco).aprova ? "esperando" : "confirmada" }] }))
  return { id }
}
/* os convites da reserva caem junto e voltam junto */
export function cancelarReserva(id: string): string {
  const e = ler()
  const clube = e.clube.atual
  const r = dadosDe(e).reservas.find((x) => x.id === id)
  if (!r) return ""
  if (e.offline) return SEM_REDE
  if (!podeCancelar(r)) return "Faltam menos de 12 horas. Para cancelar, fale com o clube."
  const presos = dadosDe(e).convites.filter((c) => c.estado === "ativo" && c.ligado === "r:" + id)
  gravar(clube, (d) => ({
    abertas: Object.fromEntries(Object.entries(d.abertas).filter(([k]) => k !== id)),
    reservas: d.reservas.map((x) => (x.id === id ? { ...x, estado: "cancelada" as const } : x)),
    convites: d.convites.map((c) => (presos.includes(c) ? { ...c, estado: "cancelado" as const } : c)),
  }))
  aviso("Reserva cancelada", () => {
    const agora = ler()
    const d = agora.clube.dados[clube]
    const recusa = agora.offline ? SEM_REDE : recusaReserva(d, agora.clube.vinculos.find((v) => v.clube === clube), r)
    if (recusa) return toast.error(recusa)
    gravar(clube, (x) => ({ reservas: x.reservas.map((y) => (y.id === id ? r : y)) }))
    for (const c of presos) devolverConvite(clube, c)
  })
  return ""
}
function devolverConvite(clube: string, c: Convite) {
  const e = ler()
  const d = e.clube.dados[clube]
  const recusa = e.offline ? SEM_REDE : recusaConvite(d, e.clube.vinculos.find((v) => v.clube === clube), c)
  if (recusa) return toast.error(recusa)
  gravar(clube, (x) => ({ convites: x.convites.map((y) => (y.id === c.id ? { ...y, estado: "ativo" as const } : y)) }))
}

export function convidar(n: Pick<Convite, "nome" | "data" | "ligado">): { erro: string } | { id: string } {
  const e = ler()
  if (e.offline) return { erro: SEM_REDE }
  const erro = recusaConvite(dadosDe(e), vinculoDe(e), n)
  if (erro) return { erro }
  const id = "c-" + Date.now()
  gravar(e.clube.atual, (d) => ({ convites: [...d.convites, { ...n, id, codigo: codigoNovo(), estado: "ativo" }] }))
  return { id }
}
export function cancelarConvite(id: string): string {
  const e = ler()
  const clube = e.clube.atual
  const c = dadosDe(e).convites.find((x) => x.id === id)
  if (!c) return ""
  if (e.offline) return SEM_REDE
  gravar(clube, (d) => ({ convites: d.convites.map((x) => (x.id === id ? { ...x, estado: "cancelado" as const } : x)) }))
  aviso("Convite cancelado", () => devolverConvite(clube, c))
  return ""
}

/* quem: ids da família que vão; vazio é desistir */
export function irAoEvento(id: string, quem: string[]): string {
  const e = ler()
  const d = dadosDe(e)
  const clube = e.clube.atual
  const x = eventosDe(d, clube).find((y) => y.id === id)
  if (!x) return "Esse evento não existe mais."
  if (e.offline) return SEM_REDE
  const antes = d.presencas[id] || []
  if (quem.length > antes.length) {
    if (!podeUsar(vinculoDe(e))) return "Sua associação ao clube não está ativa."
    if (vagasDoEvento(x, d) < quem.length - antes.length) return "Não há vagas para todos. Tire alguém da lista."
  }
  gravar(clube, (y) => ({ presencas: { ...y.presencas, [id]: quem } }))
  return ""
}
export function inscrever(turma: string, quem: string): string {
  const e = ler()
  const d = dadosDe(e)
  const t = turmaDe(turma)
  if (!t || d.inscricoes.some((i) => i.turma === turma && i.quem === quem)) return ""
  if (e.offline) return SEM_REDE
  if (!podeUsar(vinculoDe(e))) return "Sua associação ao clube não está ativa."
  const p = DEPENDENTES.find((x) => x.id === quem)
  const idade = p && recusaIdade(t, p.idade)
  if (idade) return idade
  gravar(e.clube.atual, (x) => ({ inscricoes: [...x.inscricoes, { turma, quem, estado: vagasDaTurma(t, d) > 0 ? "dentro" : "espera" }] }))
  return ""
}
export function sairDaTurma(turma: string, quem: string): string {
  const e = ler()
  const clube = e.clube.atual
  const i = dadosDe(e).inscricoes.find((x) => x.turma === turma && x.quem === quem)
  if (!i) return ""
  if (e.offline) return SEM_REDE
  gravar(clube, (d) => ({ inscricoes: d.inscricoes.filter((x) => x.turma !== turma || x.quem !== quem) }))
  aviso(i.estado === "espera" ? "Saiu da lista de espera" : "Inscrição cancelada", () => {
    if (!ler().clube.dados[clube]?.inscricoes.some((x) => x.turma === turma && x.quem === quem)) {
      const recusa = inscrever(turma, quem)
      if (recusa) toast.error(recusa)
    }
  })
  return ""
}

/* ---------- Jogos ---------- */
export function entrarNoJogo(id: string): string {
  const e = ler()
  const d = dadosDe(e)
  const j = jogosDe(d, e.clube.atual).find((x) => x.id === id)
  if (!j || passou(j)) return "Esse jogo já passou."
  if (e.offline) return SEM_REDE
  if (!podeUsar(vinculoDe(e))) return "Sua associação ao clube não está ativa."
  if (d.jogos.includes(id)) return ""
  if (faltamNoJogo(j, d) <= 0) return "O jogo já está completo."
  gravar(e.clube.atual, (x) => ({ jogos: [...x.jogos, id] }))
  return ""
}
export function sairDoJogo(id: string): string {
  const e = ler()
  if (e.offline) return SEM_REDE
  gravar(e.clube.atual, (x) => ({ jogos: x.jogos.filter((y) => y !== id) }))
  aviso("Você saiu do jogo", () => {
    const recusa = entrarNoJogo(id)
    if (recusa) toast.error(recusa)
  })
  return ""
}
/* zero fecha o jogo de novo */
export function abrirJogo(reserva: string, faltam: number): string {
  const e = ler()
  if (e.offline) return SEM_REDE
  gravar(e.clube.atual, (x) => ({
    abertas: faltam ? { ...x.abertas, [reserva]: { faltam, vieram: 0 } } : Object.fromEntries(Object.entries(x.abertas).filter(([k]) => k !== reserva)),
  }))
  return ""
}

/* ---------- Cardápio e mensalidade ---------- */
export const porNoPedido = (id: string, n: number) =>
  gravar(ler().clube.atual, (d) => ({ carrinho: Object.fromEntries(Object.entries({ ...d.carrinho, [id]: n }).filter(([, q]) => q > 0)) }))
export function pedirNaCantina(): { erro: string } | { id: string } {
  const e = ler()
  const c = dadosDe(e).carrinho
  if (e.offline) return { erro: SEM_REDE }
  if (!podeUsar(vinculoDe(e))) return { erro: "Sua associação ao clube não está ativa." }
  const id = "p-" + Date.now()
  gravar(e.clube.atual, (d) => ({ carrinho: {}, pedidos: [{ id, numero: protocoloNovo().slice(-3), itens: c, total: totalDe(c), em: Date.now(), estado: "preparando" }, ...d.pedidos] }))
  return { id }
}
export const avisarPagamento = (id: string) => gravar(ler().clube.atual, (d) => ({ pagando: [...new Set([...d.pagando, id])] }))

export const lerAviso = (id: string) => {
  const e = ler()
  if (!dadosDe(e).lidos.includes(id)) gravar(e.clube.atual, (d) => ({ lidos: [...d.lidos, id] }))
}

export function mandarMensagem(assunto: string, texto: string, foto?: string) {
  const id = "clube-msg-" + Date.now()
  gravar(ler().clube.atual, (d) => ({ mensagens: [{ id, protocolo: protocoloNovo(), assunto, texto, foto, em: Date.now() }, ...d.mensagens] }))
  enfileirar(id)
  return id
}

export function pedirRenovacao(categoria: string): string {
  if (ler().offline) return SEM_REDE
  vinculos((v) => (v.clube === ler().clube.atual ? { ...v, pedido: { protocolo: protocoloNovo(), em: Date.now() }, categoria } : v))
  return ""
}
export function pedirEntrada(clube: string, categoria: string): string {
  const e = ler()
  if (e.offline) return SEM_REDE
  if (e.clube.vinculos.some((v) => v.clube === clube)) return "Você já tem um pedido nesse clube ou já é sócio dele."
  mudar((x) => {
    x.clube = { ...x.clube, vinculos: [...x.clube.vinculos, { clube, categoria, numero: "", validade: "", estado: "analise", pedido: { protocolo: protocoloNovo(), em: Date.now() } }] }
  })
  return ""
}
export function desistirDaEntrada(clube: string) {
  const v = ler().clube.vinculos.find((x) => x.clube === clube && x.estado === "analise")
  if (!v) return
  mudar((x) => {
    x.clube = { ...x.clube, vinculos: x.clube.vinculos.filter((y) => y !== v) }
  })
  aviso("Pedido retirado", () =>
    mudar((x) => {
      if (!x.clube.vinculos.some((y) => y.clube === clube)) x.clube = { ...x.clube, vinculos: [...x.clube.vinculos, v] }
    })
  )
}

/* Faz o papel do clube: aprova o que está esperando e responde as mensagens. Só o menu de teste chama. */
export function clubeResponde(): number {
  let n = 0
  mudar((x) => {
    const c = x.clube
    const vs = c.vinculos.map((v) => {
      if (!v.pedido) return v
      n++
      return { ...v, pedido: undefined, estado: "ativo" as const, numero: v.numero || protocoloNovo(), validade: somaDias(hojeE(), 365) }
    })
    const dados = Object.fromEntries(
      vs.filter((v) => v.estado === "ativo").map((v) => {
        const d = { ...dadosNovos(), ...c.dados[v.clube] }
        return [
          v.clube,
          {
            ...d,
            reservas: d.reservas.map((r) => (r.estado === "esperando" ? (n++, { ...r, estado: "confirmada" as const }) : r)),
            pedidos: d.pedidos.map((p) => (p.estado === "preparando" ? (n++, { ...p, estado: "pronto" as const }) : p)),
            abertas: Object.fromEntries(Object.entries(d.abertas).map(([k, a]) => [k, a.vieram < a.faltam ? (n++, { ...a, vieram: a.vieram + 1 }) : a])),
            pagas: [...d.pagas, ...d.pagando.map((p) => (n++, p))],
            pagando: [],
            mensagens: d.mensagens.map((m) => (m.resposta ? m : (n++, { ...m, resposta: "Recebemos sua mensagem e já estamos cuidando disso. Se precisar, passe na secretaria do " + clubeDe(v.clube).nome + "." }))),
          },
        ]
      })
    )
    x.clube = { atual: vs.some((v) => v.clube === c.atual && v.estado === "ativo") ? c.atual : vs.find((v) => v.estado === "ativo")?.clube || "", vinculos: vs, dados }
  })
  return n
}
