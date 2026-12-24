/* Bivaque Vilas, área do morador: dados de exemplo e regras puras, sem estado do app nem tela.
   A vila é um espaço fechado: nada daqui aparece para quem não mora nela. */
import { chaveDia, codigoNovo, diaDe, hojeE, passou, protocoloNovo, somaDias } from "@/data/clube"

export type TipoVisita = "visita" | "servico" | "entrega"
export type Visita = { id: string; nome: string; tipo: TipoVisita; data: string; ini?: string; fim?: string; placa?: string; codigo: string; estado: "ativa" | "cancelada" | "entrou" | "recusada"; hora?: string }
/* quem entra sempre: dias da semana de 0 (domingo) a 6 */
export type Frequente = { id: string; nome: string; quem: string; dias: number[]; codigo: string; pausado?: boolean }
export type Chegada = { id: string; nome: string; tipo: TipoVisita; detalhe: string; em: number }
export type Encomenda = { id: string; de: string; tipo: string; chegou: string; onde: string; codigo: string; estado: "esperando" | "retirada"; autorizado?: string; quem?: string; saiu?: string }
export type NomeFoto = "portaria" | "jardim" | "quadra" | "bosque" | "salao" | "quiosque" | "rua" | "verde" | "casa" | "megafone"
export type AvisoVila = { id: string; titulo: string; texto: string; data: string; foto: NomeFoto; importante?: boolean; /* a administração pede a confirmação de leitura */ confirma?: boolean }
export type Votacao = { id: string; titulo: string; texto: string; ate: string; foto: NomeFoto; opcoes: { id: string; nome: string; desc?: string; votos: number }[] }
export type Chamado = { id: string; protocolo: string; assunto: string; texto: string; foto?: string; em: number; etapa: 0 | 1 | 2; resposta?: string }
export type EspacoVila = { id: "bosque" | "salao" | "quiosque" | "quadra"; nome: string; nota: string; cabem: number; aprova: boolean; faixas: [string, string][] }
export type ReservaVila = { id: string; espaco: EspacoVila["id"]; data: string; ini: string; fim: string; estado: "confirmada" | "esperando" | "cancelada" }
export type Documento = { id: string; titulo: string; desc: string; partes: [string, string][] }
export type Veiculo = { id: string; nome: string; placa: string }
export type Animal = { id: string; nome: string; tipo: string }

export type EstadoVila = {
  situacao: "morador" | "analise" | "nenhuma"
  pedido?: { casa: string; protocolo: string; em: number }
  casa: string
  /* dia em que os exemplos foram montados */
  base: string
  chegada: Chegada | null
  visitas: Visita[]
  frequentes: Frequente[]
  encomendas: Encomenda[]
  lidos: string[]
  confirmados: string[]
  votos: Record<string, string>
  chamados: Chamado[]
  reservas: ReservaVila[]
  veiculos: Veiculo[]
  animais: Animal[]
}

export const VILA = { nome: "Vila dos Ipês", casas: 48 }
export const TIPOS: Record<TipoVisita, { nome: string; icone: string; campo: string; exemplo: string }> = {
  visita: { nome: "Visita", icone: "person", campo: "Nome de quem vem", exemplo: "Nome e sobrenome" },
  servico: { nome: "Serviço", icone: "handyman", campo: "Quem vem fazer o serviço", exemplo: "Nome da pessoa ou da empresa" },
  entrega: { nome: "Entrega", icone: "local_shipping", campo: "De onde é a entrega", exemplo: "Loja, farmácia, mercado" },
}
export const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"]
const SEMANA_INTEIRA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"]
export const diaInteiro = (i: number) => SEMANA_INTEIRA[i]
export function diasDe(f: number[]) {
  if (f.length === 7) return "Todos os dias"
  const n = [...f].sort().map((i) => SEMANA_INTEIRA[i])
  const t = n.length > 1 ? n.slice(0, -1).join(", ") + " e " + n.at(-1) : n[0] || ""
  return t[0]?.toUpperCase() + t.slice(1)
}
export const FAMILIA_VILA = [
  { id: "marina", nome: "Marina Campos", papel: "Cônjuge", idade: 34 },
  { id: "clara", nome: "Clara Campos", papel: "Filha", idade: 8 },
]

const noDia = (k: string) => (([0, 6].includes(diaDe(k).getDay()) ? "no " : "na ") + SEMANA_INTEIRA[diaDe(k).getDay()])
export const avisosDaVila = (v: EstadoVila): AvisoVila[] => [
  { id: "agua", titulo: `Falta de água ${noDia(somaDias(v.base, 1))} de manhã`, texto: "A caixa-d'água da vila vai ser limpa das 8h às 12h. Guarde água para a manhã. Depois do meio-dia, deixe a torneira aberta por um minuto antes de usar.", data: v.base, foto: "megafone", importante: true, confirma: true },
  { id: "poda", titulo: "Poda das árvores do jardim", texto: "A equipe trabalha no jardim durante a semana inteira. Evite estacionar embaixo das árvores nesses dias.", data: somaDias(v.base, -1), foto: "jardim" },
  { id: "luzes", titulo: "Quadra com luz nova", texto: "A quadra agora tem iluminação até as 22h. Para usar à noite, reserve pelo aplicativo.", data: somaDias(v.base, -4), foto: "quadra" },
  { id: "portao", titulo: "Entrada de visitantes pelo código", texto: "Quem vem visitar mostra o código do celular na portaria. A entrada fica mais rápida e a portaria não precisa ligar para a sua casa.", data: somaDias(v.base, -10), foto: "portaria" },
]
export const votacoesDe = (v: EstadoVila): Votacao[] => [
  {
    id: "parquinho", titulo: "O que fazer primeiro no parquinho?", texto: "A verba deste semestre paga uma das três obras. As outras voltam para a próxima votação.", ate: somaDias(v.base, 5), foto: "verde",
    opcoes: [
      { id: "piso", nome: "Piso macio", desc: "Troca a areia por piso que amortece quedas.", votos: 14 },
      { id: "sombra", nome: "Cobertura de sombra", desc: "Lona sobre o escorregador e os balanços.", votos: 11 },
      { id: "brinquedo", nome: "Brinquedos novos", desc: "Dois balanços e uma gangorra.", votos: 6 },
    ],
  },
  {
    id: "salao", titulo: "Horário do salão no fim de semana", texto: "A administração perguntou até que horas o salão pode funcionar às sextas e aos sábados.", ate: somaDias(v.base, -6), foto: "salao",
    opcoes: [
      { id: "22", nome: "Até as 22h", votos: 23 },
      { id: "23", nome: "Até as 23h", votos: 16 },
    ],
  },
]
export const aberta = (x: Votacao) => x.ate >= hojeE()
export const votosDe = (x: Votacao, v: EstadoVila) => x.opcoes.reduce((n, o) => n + o.votos, 0) + (v.votos[x.id] && aberta(x) ? 1 : 0)

export const ESPACOS_VILA: EspacoVila[] = [
  { id: "bosque", nome: "Churrasqueira", nota: "Coberta, com pia, mesas e bancos.", cabem: 20, aprova: false, faixas: [["10:00", "15:00"], ["16:00", "21:00"]] },
  { id: "salao", nome: "Salão de festas", nota: "Fechado, com cozinha e banheiros.", cabem: 60, aprova: true, faixas: [["09:00", "13:00"], ["14:00", "18:00"], ["18:00", "22:00"]] },
  { id: "quiosque", nome: "Quiosque", nota: "Pequeno, bom para um lanche em família.", cabem: 10, aprova: false, faixas: [["09:00", "12:00"], ["13:00", "16:00"], ["17:00", "20:00"]] },
  { id: "quadra", nome: "Quadra", nota: "Coberta. Futebol, vôlei e basquete.", cabem: 14, aprova: false, faixas: [["08:00", "10:00"], ["10:00", "12:00"], ["16:00", "18:00"], ["18:00", "20:00"], ["20:00", "22:00"]] },
]
export const espacoDaVila = (id: string) => ESPACOS_VILA.find((x) => x.id === id) || ESPACOS_VILA[0]
export const DIAS_ANTES = 21
/* reservas de outras casas: sempre as mesmas no mesmo dia, e nunca dizem de quem são */
function sorteio(t: string) {
  let h = 2166136261
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) % 100
}
export type Faixa = { ini: string; fim: string; estado: "livre" | "ocupado" | "seu" }
export function faixasLivres(v: EstadoVila, espaco: string, data: string, agora = new Date()): Faixa[] {
  const hoje = chaveDia(agora)
  const h = agora.toTimeString().slice(0, 5)
  const fds = [0, 6].includes(diaDe(data).getDay())
  return espacoDaVila(espaco).faixas.filter(([ini]) => data > hoje || (data === hoje && ini > h)).map(([ini, fim]) => ({
    ini, fim,
    estado: v.reservas.some((r) => r.estado !== "cancelada" && r.espaco === espaco && r.data === data && r.ini === ini) ? "seu" : sorteio(`${espaco}/${data}/${ini}`) < (fds ? 50 : 20) ? "ocupado" : "livre",
  }))
}
export function livreEm(v: EstadoVila, espaco: string, de = hojeE()) {
  for (let i = 0; i <= DIAS_ANTES; i++) {
    const k = somaDias(de, i)
    if (k > somaDias(hojeE(), DIAS_ANTES)) return
    const f = faixasLivres(v, espaco, k).find((x) => x.estado === "livre")
    if (f) return { data: k, ...f }
  }
}
export function recusaDaReserva(v: EstadoVila, espaco: string, data: string, ini: string) {
  const f = faixasLivres(v, espaco, data).find((x) => x.ini === ini)
  if (!f || f.estado !== "livre") return "Esse horário acabou de ser ocupado. Escolha outro."
  if (v.reservas.filter((r) => r.estado !== "cancelada" && !passou(r)).length >= 3) return "Sua casa já tem 3 reservas marcadas. Cancele uma ou espere uma passar."
  return ""
}

export const DOCUMENTOS: Documento[] = [
  { id: "regras", titulo: "Regras da vila", desc: "Silêncio, obras, animais e visitantes", partes: [
    ["Silêncio", "Das 22h às 7h. Nos domingos e feriados, até as 9h."],
    ["Obras e consertos", "De segunda a sexta, das 8h às 17h, e no sábado, até o meio-dia. Avise a administração antes de começar."],
    ["Animais", "Passeio sempre com guia. Quem passeia recolhe a sujeira."],
    ["Visitantes", "Quem mora na casa responde por quem recebe. O visitante estaciona nas vagas da entrada."],
    ["Lixo", "Coleta às segundas, quartas e sextas. O reciclável sai na quinta."],
  ] },
  { id: "mudanca", titulo: "Guia de quem chega ou sai", desc: "Vistoria, chaves e caminhão", partes: [
    ["Antes", "Avise a data com 5 dias de antecedência, em Pedir algo, no assunto Mudança."],
    ["Caminhão", "Entra das 8h às 17h, de segunda a sábado, pela entrada de serviço."],
    ["Vistoria", "Alguém da administração confere a casa com você, na chegada e na saída."],
    ["Chaves", "A entrega e a devolução são feitas na administração."],
  ] },
  { id: "ata", titulo: "Ata da última reunião", desc: "O que ficou decidido", partes: [
    ["Parquinho", "A obra vai para votação no aplicativo, com um voto por casa."],
    ["Quadra", "Aprovada a troca da iluminação."],
    ["Portaria", "A entrada de visitantes passa a usar o código do celular."],
  ] },
]
export const ASSUNTOS_VILA = ["Conserto na casa", "Iluminação e rua", "Mudança", "Vistoria da casa", "Barulho", "Outro assunto"]
export const ETAPAS = ["Recebido", "Em andamento", "Resolvido"]

export const visitaVale = (x: Visita) => x.estado === "ativa" && !passou({ data: x.data, fim: x.fim })
export const entraHoje = (f: Frequente, k = hojeE()) => !f.pausado && f.dias.includes(diaDe(k).getDay())

/* ---------- Pontos de partida ---------- */
const CHEGADAS: Omit<Chegada, "id" | "em">[] = [
  { nome: "Farmácia do Bairro", tipo: "entrega", detalhe: "Entrega de moto. Pediu para ir até a sua porta." },
  { nome: "Paulo Mendes", tipo: "servico", detalhe: "Disse que veio olhar a máquina de lavar." },
  { nome: "Beatriz Rocha", tipo: "visita", detalhe: "Está de carro, com uma criança." },
]
export const chegadaNova = (n = 0): Chegada => ({ ...CHEGADAS[n % CHEGADAS.length], id: "g-" + Date.now(), em: Date.now() })
export function moradorNovo(cheio = true, hoje = hojeE()): EstadoVila {
  const v: EstadoVila = {
    situacao: "morador", casa: "12", base: hoje, chegada: null, visitas: [], frequentes: [], encomendas: [], lidos: ["portao", "luzes"], confirmados: [], votos: { salao: "22" },
    chamados: [], reservas: [], veiculos: [], animais: [],
  }
  if (!cheio) return { ...v, votos: {} }
  return {
    ...v,
    chegada: chegadaNova(),
    visitas: [
      { id: "v-1", nome: "Luísa Prado", tipo: "visita", data: hoje, codigo: codigoNovo(), estado: "ativa" },
      { id: "v-2", nome: "Técnico do ar-condicionado", tipo: "servico", data: somaDias(hoje, 1), ini: "14:00", fim: "17:00", codigo: codigoNovo(), estado: "ativa" },
      { id: "v-3", nome: "Marcos Prado", tipo: "visita", data: somaDias(hoje, -3), codigo: codigoNovo(), estado: "entrou", hora: "16h20" },
      { id: "v-4", nome: "Loja de móveis", tipo: "entrega", data: somaDias(hoje, -6), codigo: codigoNovo(), estado: "entrou", hora: "10h05" },
    ],
    frequentes: [
      { id: "f-1", nome: "Helena Campos", quem: "Avó", dias: [0, 1, 2, 3, 4, 5, 6], codigo: codigoNovo() },
      { id: "f-2", nome: "Sônia Ramos", quem: "Diarista", dias: [2, 5], codigo: codigoNovo() },
    ],
    encomendas: [
      { id: "e-1", de: "Compra pela internet", tipo: "Caixa média", chegou: hoje, onde: "Prateleira 3", codigo: codigoNovo(), estado: "esperando" },
      { id: "e-2", de: "Correios", tipo: "Carta registrada", chegou: somaDias(hoje, -1), onde: "Balcão", codigo: codigoNovo(), estado: "esperando" },
      { id: "e-3", de: "Compra pela internet", tipo: "Pacote pequeno", chegou: somaDias(hoje, -8), onde: "Prateleira 1", codigo: codigoNovo(), estado: "retirada", quem: "Marina Campos", saiu: somaDias(hoje, -7) },
    ],
    chamados: [{ id: "h-1", protocolo: "482913", assunto: "Iluminação e rua", texto: "O poste em frente à casa 12 está piscando desde ontem à noite.", em: Date.now() - 2 * 864e5, etapa: 1, resposta: "A equipe já foi avisada e troca a lâmpada nesta semana." }],
    reservas: [{ id: "r-1", espaco: "bosque", data: somaDias(hoje, 4), ini: "10:00", fim: "15:00", estado: "confirmada" }],
    veiculos: [{ id: "c-1", nome: "Carro prata", placa: "ABC1D23" }],
    animais: [{ id: "a-1", nome: "Thor", tipo: "Cachorro" }],
  }
}
export type SituacaoVila = "morador" | "vazia" | "analise" | "nenhuma"
export function simularVila(s: SituacaoVila): EstadoVila {
  if (s === "morador") return moradorNovo()
  if (s === "vazia") return moradorNovo(false)
  const v: EstadoVila = { ...moradorNovo(false), situacao: s, casa: "" }
  return s === "analise" ? { ...v, pedido: { casa: "12", protocolo: protocoloNovo(), em: Date.now() - 864e5 } } : v
}
export const vilaInicial = (): EstadoVila => simularVila("morador")
/* os exemplos envelhecem: depois de uma semana recomeçam a partir de hoje */
export function renovarVila(v: EstadoVila): EstadoVila {
  if (!v || !Array.isArray(v.visitas) || !v.base) return vilaInicial()
  return v.situacao !== "morador" || (v.base <= hojeE() && somaDias(v.base, 5) >= hojeE()) ? v : vilaInicial()
}
