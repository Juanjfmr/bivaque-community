import { toast } from "sonner"
import { codigoNovo, hojeE, protocoloNovo } from "@/data/clube"
import { aberta, chegadaNova, espacoDaVila, moradorNovo, recusaDaReserva, votacoesDe, type EstadoVila, type Frequente, type Visita } from "@/data/vila-morador"
import { aviso, enfileirar, ler, mudar, nivel, type Estado } from "./store"
import { SEM_REDE } from "./clube"

/* Ações da área da vila. O que depende da portaria precisa de internet; o pedido à administração espera na fila. */
export const moraNaVila = (e: Estado) => nivel(e) === 2 && e.vila.situacao === "morador"
const gravar = (f: (v: EstadoVila) => Partial<EstadoVila>) => mudar((x) => { x.vila = { ...x.vila, ...f(x.vila) } })
const agora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }).replace(":", "h")

export function liberar(n: Pick<Visita, "nome" | "tipo" | "data" | "ini" | "fim" | "placa">): { erro: string } | { id: string } {
  if (ler().offline) return { erro: SEM_REDE }
  if (n.data < hojeE()) return { erro: "Escolha um dia a partir de hoje." }
  if (n.ini && n.fim && n.fim <= n.ini) return { erro: "O horário de saída precisa ser depois da chegada." }
  const id = "v-" + Date.now()
  gravar((v) => ({ visitas: [...v.visitas, { ...n, id, codigo: codigoNovo(), estado: "ativa" }] }))
  return { id }
}
export function liberarSempre(n: Pick<Frequente, "nome" | "quem" | "dias">): { erro: string } | { id: string } {
  if (ler().offline) return { erro: SEM_REDE }
  if (!n.dias.length) return { erro: "Escolha pelo menos um dia da semana." }
  const id = "f-" + Date.now()
  gravar((v) => ({ frequentes: [...v.frequentes, { ...n, id, codigo: codigoNovo() }] }))
  return { id }
}
export function cancelarVisita(id: string): string {
  if (ler().offline) return SEM_REDE
  const troca = (estado: Visita["estado"]) => gravar((v) => ({ visitas: v.visitas.map((x) => (x.id === id ? { ...x, estado } : x)) }))
  troca("cancelada")
  aviso("Entrada cancelada", () => (ler().offline ? toast.error(SEM_REDE) : troca("ativa")))
  return ""
}
export function pausarFrequente(id: string, pausado: boolean): string {
  if (ler().offline) return SEM_REDE
  gravar((v) => ({ frequentes: v.frequentes.map((x) => (x.id === id ? { ...x, pausado } : x)) }))
  return ""
}
export function tirarFrequente(id: string): string {
  if (ler().offline) return SEM_REDE
  const f = ler().vila.frequentes.find((x) => x.id === id)
  if (!f) return ""
  gravar((v) => ({ frequentes: v.frequentes.filter((x) => x.id !== id) }))
  aviso("Saiu da lista", () => gravar((v) => ({ frequentes: [...v.frequentes, f] })))
  return ""
}
/* resposta a quem está parado na portaria: fica no histórico da casa */
export function responderPortaria(deixa: boolean): string {
  const c = ler().vila.chegada
  if (!c) return ""
  if (ler().offline) return SEM_REDE
  gravar((v) => ({ chegada: null, visitas: [...v.visitas, { id: "v-" + c.id, nome: c.nome, tipo: c.tipo, data: hojeE(), codigo: codigoNovo(), estado: deixa ? "entrou" : "recusada", hora: agora() }] }))
  if (deixa) toast.success("Entrada liberada")
  else toast("A portaria vai avisar que não pode entrar")
  return ""
}
export function autorizarRetirada(id: string, nome: string): string {
  if (ler().offline) return SEM_REDE
  gravar((v) => ({ encomendas: v.encomendas.map((x) => (x.id === id ? { ...x, autorizado: nome || undefined } : x)) }))
  return ""
}
export const lerAvisoVila = (id: string) => { if (!ler().vila.lidos.includes(id)) gravar((v) => ({ lidos: [...v.lidos, id] })) }
export function confirmarAviso(id: string): string {
  if (ler().offline) return SEM_REDE
  gravar((v) => ({ confirmados: [...new Set([...v.confirmados, id])] }))
  return ""
}
export function votar(id: string, opcao: string): string {
  const v = ler().vila
  const x = votacoesDe(v).find((y) => y.id === id)
  if (!x || !aberta(x)) return "Esta votação já terminou."
  if (ler().offline) return SEM_REDE
  gravar((y) => ({ votos: { ...y.votos, [id]: opcao } }))
  return ""
}
export function abrirChamado(assunto: string, texto: string, foto?: string) {
  const id = "vila-" + Date.now()
  gravar((v) => ({ chamados: [{ id, protocolo: protocoloNovo(), assunto, texto, foto, em: Date.now(), etapa: 0 }, ...v.chamados] }))
  enfileirar(id)
  return id
}
export function reservarNaVila(espaco: string, data: string, ini: string): { erro: string } | { id: string } {
  if (ler().offline) return { erro: SEM_REDE }
  const erro = recusaDaReserva(ler().vila, espaco, data, ini)
  if (erro) return { erro }
  const x = espacoDaVila(espaco)
  const id = "r-" + Date.now()
  gravar((v) => ({ reservas: [...v.reservas, { id, espaco: x.id, data, ini, fim: x.faixas.find((f) => f[0] === ini)![1], estado: x.aprova ? "esperando" : "confirmada" }] }))
  return { id }
}
export function cancelarReservaVila(id: string): string {
  if (ler().offline) return SEM_REDE
  const r = ler().vila.reservas.find((x) => x.id === id)
  if (!r) return ""
  gravar((v) => ({ reservas: v.reservas.map((x) => (x.id === id ? { ...x, estado: "cancelada" as const } : x)) }))
  aviso("Reserva cancelada", () => {
    const recusa = ler().offline ? SEM_REDE : recusaDaReserva(ler().vila, r.espaco, r.data, r.ini)
    if (recusa) return toast.error(recusa)
    gravar((v) => ({ reservas: v.reservas.map((x) => (x.id === id ? r : x)) }))
  })
  return ""
}
export function porNaCasa(o: { veiculo: { nome: string; placa: string } } | { animal: { nome: string; tipo: string } }) {
  const id = "n-" + Date.now()
  gravar((v) => ("veiculo" in o ? { veiculos: [...v.veiculos, { id, ...o.veiculo }] } : { animais: [...v.animais, { id, ...o.animal }] }))
}
export function tirarDaCasa(id: string) {
  const { veiculos, animais } = ler().vila
  gravar((v) => ({ veiculos: v.veiculos.filter((x) => x.id !== id), animais: v.animais.filter((x) => x.id !== id) }))
  aviso("Saiu da sua casa", () => gravar(() => ({ veiculos, animais })))
}
export function pedirVila(casa: string): string {
  if (ler().offline) return SEM_REDE
  gravar(() => ({ situacao: "analise", pedido: { casa, protocolo: protocoloNovo(), em: Date.now() } }))
  return ""
}
export function desistirDaVila() {
  const antes = ler().vila
  gravar(() => ({ situacao: "nenhuma", pedido: undefined }))
  aviso("Pedido retirado", () => gravar(() => antes))
}

/* Fazem o papel da portaria e da administração. Só o menu de teste chama. */
let vez = 0
export const chegarAlguem = () => gravar(() => ({ chegada: chegadaNova(++vez) }))
export function vilaResponde() {
  const v = ler().vila
  if (v.situacao === "analise") return mudar((x) => { x.vila = { ...moradorNovo(false), casa: v.pedido?.casa || "12" } })
  gravar((y) => ({
    encomendas: y.encomendas.map((x) => (x.estado === "esperando" ? { ...x, estado: "retirada" as const, quem: x.autorizado || "Você", saiu: hojeE() } : x)),
    reservas: y.reservas.map((r) => (r.estado === "esperando" ? { ...r, estado: "confirmada" as const } : r)),
    chamados: y.chamados.map((c) => (c.etapa < 2 ? { ...c, etapa: (c.etapa + 1) as 1 | 2, resposta: c.etapa ? "Pronto, foi resolvido. Se voltar a acontecer, escreva de novo." : "Recebemos seu pedido e já estamos cuidando dele." } : c)),
    visitas: y.visitas.map((x) => (x.estado === "ativa" && x.data === hojeE() ? { ...x, estado: "entrou" as const, hora: agora() } : x)),
  }))
}
