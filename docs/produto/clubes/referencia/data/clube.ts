/* Clubes militares: dados de exemplo e regras puras, sem estado do app nem tela.
   Datas em "aaaa-mm-dd" e horas em "hh:mm", sempre no relógio do aparelho. */

export type Espaco = {
  id: string
  nome: string
  icone: string
  nota: string
  cabem: number
  /* o clube precisa confirmar antes de valer */
  aprova: boolean
  /* faixas fixas; sem elas, de hora em hora das 8h às 22h */
  faixas?: [string, string][]
}
export type Categoria = { id: string; nome: string; convites: number }
export type Clube = { id: string; nome: string; cidade: string; descricao: string; espacos: string[] }
export type Pessoa = { id: string; nome: string; parentesco: string; idade: number }
export type Evento = { id: string; nome: string; data: string; ini: string; fim: string; local: string; descricao: string; vagas: number; ocupadas: number; preco: number }
export type Turma = { id: string; nome: string; icone: string; dias: string; hora: string; local: string; professor: string; publico: string; de: number; ate: number; vagas: number; ocupadas: number; preco: number }
export type Aviso = { id: string; titulo: string; texto: string; data: string; importante?: boolean }

export type Reserva = { id: string; espaco: string; data: string; ini: string; fim: string; pessoas: number; estado: "confirmada" | "esperando" | "cancelada" }
export type Convite = { id: string; nome: string; data: string; ligado: string; codigo: string; estado: "ativo" | "cancelado" }
export type Inscricao = { turma: string; quem: string; estado: "dentro" | "espera" }
export type Mensagem = { id: string; protocolo: string; assunto: string; texto: string; foto?: string; em: number; resposta?: string }
export type Pedido = { protocolo: string; em: number }
export type Vinculo = {
  clube: string
  categoria: string
  numero: string
  validade: string
  estado: "ativo" | "analise"
  /* pedido de entrada ou de renovação esperando o clube */
  pedido?: Pedido
}
export type DadosClube = {
  /* dia em que os exemplos foram montados; os eventos contam a partir dele */
  base: string
  reservas: Reserva[]
  convites: Convite[]
  /* quem da família vai a cada evento */
  presencas: Record<string, string[]>
  inscricoes: Inscricao[]
  lidos: string[]
  mensagens: Mensagem[]
  /* jogos de outros sócios em que a pessoa entrou */
  jogos: string[]
  /* reservas abertas para outros sócios: quantos faltam e quantos já entraram */
  abertas: Record<string, { faltam: number; vieram: number }>
  carrinho: Record<string, number>
  pedidos: PedidoCantina[]
  pagas: string[]
  pagando: string[]
}
/* jogo marcado por outro sócio; nunca diz quem é */
export type Jogo = { id: string; nome: string; espaco: string; data: string; ini: string; fim: string; nivel: string; cabem: number; vao: number }
export type Prato = { id: string; nome: string; desc: string; preco: number; grupo: string }
export type PedidoCantina = { id: string; numero: string; itens: Record<string, number>; total: number; em: number; estado: "preparando" | "pronto" }
export type Mensalidade = { id: string; mes: string; vence: string; valor: number; estado: "aberta" | "esperando" | "paga" }
export type EstadoClube = { atual: string; vinculos: Vinculo[]; dados: Record<string, DadosClube> }

/* ---------- Dia e hora ---------- */
const dois = (n: number) => String(n).padStart(2, "0")
export const chaveDia = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
export const diaDe = (k: string) => {
  const [a, m, d] = k.split("-").map(Number)
  return new Date(a, m - 1, d)
}
export const somaDias = (k: string, n: number) => {
  const d = diaDe(k)
  d.setDate(d.getDate() + n)
  return chaveDia(d)
}
export const hojeE = () => chaveDia(new Date())
const horaAgora = (agora: Date) => `${dois(agora.getHours())}:${dois(agora.getMinutes())}`
const instante = (data: string, hora: string) => {
  const d = diaDe(data)
  const [h, m] = hora.split(":").map(Number)
  d.setHours(h, m)
  return d.getTime()
}
/* 08:00 vira 8h e 07:30 vira 7h30 */
export const hora = (h: string) => `${Number(h.slice(0, 2))}h${h.endsWith("00") ? "" : h.slice(3)}`
export const periodo = (ini: string, fim: string) => `${hora(ini)} às ${hora(fim)}`
export function diaCurto(k: string) {
  if (k === hojeE()) return "Hoje"
  if (k === somaDias(hojeE(), 1)) return "Amanhã"
  const t = diaDe(k).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "")
  return t[0].toUpperCase() + t.slice(1)
}
export function diaLongo(k: string) {
  const t = diaDe(k).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })
  return t[0].toUpperCase() + t.slice(1)
}
export const dataCheia = (k: string) => diaDe(k).toLocaleDateString("pt-BR")
export const nomeDoMes = (k: string) => diaDe(k).toLocaleDateString("pt-BR", { month: "long" })

/* ---------- O que o clube oferece ---------- */
export const ESPACOS: Espaco[] = [
  { id: "quadra", nome: "Quadra poliesportiva", icone: "sports_soccer", nota: "Coberta. Futsal, vôlei e basquete.", cabem: 12, aprova: false },
  { id: "areia", nome: "Quadra de areia", icone: "sports_volleyball", nota: "Vôlei e beach tennis.", cabem: 8, aprova: false },
  { id: "bosque", nome: "Churrasqueira do bosque", icone: "outdoor_grill", nota: "Pia, mesas e cobertura.", cabem: 20, aprova: true, faixas: [["10:00", "15:00"], ["16:00", "21:00"]] },
  { id: "quiosque", nome: "Quiosque", icone: "deck", nota: "Coberto, com pia e mesas.", cabem: 15, aprova: true, faixas: [["10:00", "15:00"], ["16:00", "21:00"]] },
  { id: "salao", nome: "Salão de eventos", icone: "celebration", nota: "Fechado, com ar-condicionado.", cabem: 90, aprova: true, faixas: [["09:00", "13:00"], ["14:00", "18:00"], ["18:00", "22:00"]] },
]
export const espacoDe = (id: string) => ESPACOS.find((x) => x.id === id)!

export const CLUBES: Clube[] = [
  { id: "lago", nome: "Clube do Lago", cidade: "Brasília, DF", descricao: "Quadras, churrasqueiras, piscina e salão de eventos.", espacos: ["quadra", "areia", "bosque", "quiosque", "salao"] },
  { id: "serra", nome: "Clube da Serra", cidade: "Santa Maria, RS", descricao: "Quadra coberta, churrasqueira e salão.", espacos: ["quadra", "bosque", "salao"] },
  { id: "dunas", nome: "Clube das Dunas", cidade: "Natal, RN", descricao: "Quadra de areia, quiosque e salão.", espacos: ["areia", "quiosque", "salao"] },
]
export const clubeDe = (id: string) => CLUBES.find((x) => x.id === id) || CLUBES[0]

export const CATEGORIAS: Categoria[] = [
  { id: "ativa", nome: "Militar da ativa", convites: 10 },
  { id: "veterano", nome: "Veterano", convites: 10 },
  { id: "pensionista", nome: "Pensionista", convites: 6 },
  { id: "civil", nome: "Associado civil", convites: 4 },
  { id: "temporario", nome: "Temporário", convites: 2 },
]
export const categoriaDe = (id: string) => CATEGORIAS.find((x) => x.id === id) || CATEGORIAS[0]

/* A família no clube. Menor de idade não tem conta: entra com o titular. */
export const DEPENDENTES: Pessoa[] = [
  { id: "marina", nome: "Marina Campos", parentesco: "Cônjuge", idade: 34 },
  { id: "clara", nome: "Clara Campos", parentesco: "Filha", idade: 8 },
]

const TURMAS: Turma[] = [
  { id: "natacao", nome: "Natação infantil", icone: "pool", dias: "Terça e quinta", hora: "16h30", local: "Piscina", professor: "Prof.ª Camila", publico: "4 a 9 anos", de: 4, ate: 9, vagas: 12, ocupadas: 9, preco: 95 },
  { id: "volei", nome: "Vôlei recreativo", icone: "sports_volleyball", dias: "Segunda e quarta", hora: "18h", local: "Quadra poliesportiva", professor: "Prof. André", publico: "14 anos ou mais", de: 14, ate: 120, vagas: 16, ocupadas: 11, preco: 0 },
  { id: "beach", nome: "Beach tennis", icone: "sports_tennis", dias: "Terça e sexta", hora: "7h", local: "Quadra de areia", professor: "Prof.ª Lívia", publico: "Adultos", de: 18, ate: 120, vagas: 8, ocupadas: 6, preco: 120 },
  { id: "futsal", nome: "Futsal infantil", icone: "sports_soccer", dias: "Sábado", hora: "9h", local: "Quadra poliesportiva", professor: "Prof. Renato", publico: "6 a 12 anos", de: 6, ate: 12, vagas: 14, ocupadas: 14, preco: 80 },
]

/* cada clube só tem as aulas que cabem nos espaços dele */
export const turmasDe = (clube: string) => TURMAS.filter((t) => (t.local === "Piscina" ? clube === "lago" : clubeDe(clube).espacos.some((x) => espacoDe(x).nome === t.local)))
export const turmaDe = (id: string) => TURMAS.find((t) => t.id === id)

const temLocal = (clube: string, local: string) => local === "Área verde" || clubeDe(clube).espacos.some((x) => espacoDe(x).nome === local)
export const eventosDe = (d: DadosClube, clube: string): Evento[] => ([
  { id: "manha", nome: "Manhã em família", data: somaDias(d.base, 8), ini: "09:00", fim: "13:00", local: "Área verde", descricao: "Brincadeiras e atividades ao ar livre para a família inteira.", vagas: 80, ocupadas: 46, preco: 0 },
  { id: "pipas", nome: "Oficina de pipas", data: somaDias(d.base, 11), ini: "15:00", fim: "17:00", local: "Área verde", descricao: "Cada criança monta e leva a sua pipa. O clube dá o material.", vagas: 30, ocupadas: 30, preco: 0 },
  { id: "torneio", nome: "Torneio de vôlei", data: somaDias(d.base, 15), ini: "08:00", fim: "12:00", local: "Quadra poliesportiva", descricao: "Os times são montados na hora, com sócios e dependentes.", vagas: 48, ocupadas: 31, preco: 0 },
  { id: "noite", nome: "Noite dos associados", data: somaDias(d.base, 22), ini: "19:00", fim: "23:00", local: "Salão de eventos", descricao: "Música ao vivo e jantar. O pagamento é feito na entrada.", vagas: 120, ocupadas: 87, preco: 20 },
] as Evento[]).filter((x) => temLocal(clube, x.local))
export const avisosDe = (d: DadosClube, clube: string): Aviso[] => ([
  { id: "piscina", titulo: "Piscina fechada para limpeza", texto: "A piscina fecha na segunda-feira, o dia inteiro. Na terça ela abre no horário normal, às 8h.", data: somaDias(d.base, -1), importante: true },
  { id: "luz", titulo: "Troca das luzes da quadra de areia", texto: "A partir desta semana a quadra de areia tem iluminação nova. As reservas da noite continuam até as 22h.", data: somaDias(d.base, -3) },
  { id: "convites", titulo: "Como funcionam os convites", texto: "Cada sócio tem uma quantidade de convites por mês, de acordo com a categoria. O convidado mostra o código do celular na entrada.", data: somaDias(d.base, -9) },
] as Aviso[]).filter((a) => a.id === "convites" || clube === "lago")

/* O clube abre das 8h às 22h; a piscina fecha mais cedo e não abre na segunda. */
export function abertoAgora(agora = new Date()) {
  const h = agora.getHours()
  return h >= 8 && h < 22 ? "Aberto até as 22h" : h < 8 ? "Abre às 8h" : "Abre amanhã, às 8h"
}
export function piscinaAgora(agora = new Date()) {
  const h = agora.getHours()
  if (agora.getDay() === 1) return "fechada hoje"
  return h < 8 ? "abre às 8h" : h < 18 ? "aberta até 18h" : "fechada agora"
}
export const jogosDe = (d: DadosClube, clube: string): Jogo[] => ([
  { id: "j-volei", nome: "Vôlei de areia", espaco: "areia", data: somaDias(d.base, 1), ini: "17:00", fim: "18:00", nivel: "Todos os níveis", cabem: 8, vao: 6 },
  { id: "j-fut", nome: "Futsal", espaco: "quadra", data: somaDias(d.base, 2), ini: "20:00", fim: "21:00", nivel: "Só por diversão", cabem: 10, vao: 7 },
  { id: "j-beach", nome: "Beach tennis em dupla", espaco: "areia", data: somaDias(d.base, 4), ini: "08:00", fim: "09:00", nivel: "Quem está começando", cabem: 4, vao: 3 },
  { id: "j-basquete", nome: "Basquete", espaco: "quadra", data: somaDias(d.base, 5), ini: "17:00", fim: "18:00", nivel: "Joga há algum tempo", cabem: 10, vao: 10 },
] as Jogo[]).filter((j) => clubeDe(clube).espacos.includes(j.espaco))
export const faltamNoJogo = (j: Jogo, d: DadosClube) => j.cabem - j.vao - (d.jogos.includes(j.id) ? 1 : 0)
export const JOGAVEIS = ["quadra", "areia"]

export const CARDAPIO: Prato[] = [
  { id: "feijoada", nome: "Feijoada", desc: "Arroz, couve, farofa e laranja. Serve uma pessoa.", preco: 38, grupo: "Pratos" },
  { id: "file", nome: "Filé com fritas", desc: "Filé grelhado, arroz, feijão e batata frita.", preco: 42, grupo: "Pratos" },
  { id: "infantil", nome: "Prato infantil", desc: "Frango, arroz, feijão e purê.", preco: 24, grupo: "Pratos" },
  { id: "pastel", nome: "Porção de pastel", desc: "Seis unidades, de carne ou queijo.", preco: 28, grupo: "Porções" },
  { id: "batata", nome: "Batata frita", desc: "Para duas pessoas.", preco: 26, grupo: "Porções" },
  { id: "suco", nome: "Suco natural", desc: "Laranja, abacaxi ou maracujá.", preco: 10, grupo: "Bebidas" },
  { id: "agua", nome: "Água", desc: "Com ou sem gás.", preco: 5, grupo: "Bebidas" },
  { id: "coco", nome: "Água de coco", desc: "Gelada, no coco.", preco: 12, grupo: "Bebidas" },
]
export const totalDe = (c: Record<string, number>) => CARDAPIO.reduce((n, p) => n + p.preco * (c[p.id] || 0), 0)
export const quantosNo = (c: Record<string, number>) => Object.values(c).reduce((a, b) => a + b, 0)

/* mensalidade deste mês e as três anteriores, com vencimento no dia 10 do mês seguinte */
export function mensalidadesDe(d: DadosClube): Mensalidade[] {
  const b = diaDe(d.base)
  return [0, 1, 2, 3].map((n) => {
    const mes = chaveDia(new Date(b.getFullYear(), b.getMonth() - n, 1))
    const id = mes.slice(0, 7)
    return { id, mes, vence: chaveDia(new Date(b.getFullYear(), b.getMonth() - n + 1, 10)), valor: 120, estado: n || d.pagas.includes(id) ? "paga" : d.pagando.includes(id) ? "esperando" : "aberta" }
  })
}

/* ---------- Agenda ---------- */
/* Horários de outras pessoas, sempre os mesmos para o mesmo dia. Nunca dizem de quem são. */
function sorteio(t: string) {
  let h = 2166136261
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619)
  h ^= h >>> 15
  h = Math.imul(h, 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) % 100
}
export const faixasDe = (x: Espaco): [string, string][] => x.faixas || Array.from({ length: 14 }, (_, i) => [`${dois(8 + i)}:00`, `${dois(9 + i)}:00`])
const cruza = (a: { ini: string; fim: string }, b: { ini: string; fim: string }) => a.ini < b.fim && b.ini < a.fim
function deOutraPessoa(clube: string, espaco: string, data: string, ini: string) {
  const dia = diaDe(data).getDay()
  /* aulas da quadra: sábado de manhã, segunda e quarta à noite */
  if (espaco === "quadra" && ((dia === 6 && ini === "09:00") || ([1, 3].includes(dia) && ini === "18:00"))) return true
  const fds = dia === 0 || dia === 6
  const cheio = espacoDe(espaco).faixas ? (fds ? 55 : 22) : ini >= "18:00" || fds ? 45 : 18
  return sorteio(`${clube}/${espaco}/${data}/${ini}`) < cheio
}
export type Horario = { ini: string; fim: string; estado: "livre" | "ocupado" | "seu" }
export const vale = (r: Reserva) => r.estado !== "cancelada"
export function horariosDe(d: DadosClube, clube: string, espaco: string, data: string, agora = new Date()): Horario[] {
  const hoje = chaveDia(agora)
  const eventos = eventosDe(d, clube).filter((x) => x.data === data && x.local === espacoDe(espaco).nome)
  const jogos = jogosDe(d, clube).filter((j) => j.espaco === espaco && j.data === data)
  return faixasDe(espacoDe(espaco))
    .filter(([ini]) => data > hoje || (data === hoje && ini > horaAgora(agora)))
    .map(([ini, fim]) => {
      const minha = d.reservas.some((r) => vale(r) && r.espaco === espaco && r.data === data && cruza(r, { ini, fim }))
      return { ini, fim, estado: minha ? "seu" : [...eventos, ...jogos].some((x) => cruza(x, { ini, fim })) || deOutraPessoa(clube, espaco, data, ini) ? "ocupado" : "livre" }
    })
}

/* o primeiro horário livre a partir de um dia; "ate" limita a busca */
export function proximoLivre(d: DadosClube, clube: string, espaco: string, de = hojeE(), ate = somaDias(hojeE(), REGRAS.diasAntes)) {
  for (let k = de; k <= ate; k = somaDias(k, 1)) {
    const h = horariosDe(d, clube, espaco, k).find((x) => x.estado === "livre")
    if (h) return { data: k, ...h }
  }
}

/* ---------- Regras ---------- */
export const REGRAS = { porSemana: 2, futuras: 4, diasAntes: 30, horasCancelar: 12, porReserva: 6 }

export const vencido = (v: Vinculo, hoje = hojeE()) => v.estado === "ativo" && v.validade < hoje
export const podeUsar = (v: Vinculo | undefined) => !!v && v.estado === "ativo" && !vencido(v)
export const passou = (x: { data: string; fim?: string }, agora = new Date()) => instante(x.data, x.fim || "23:59") <= agora.getTime()
const semanaDe = (k: string) => somaDias(k, -diaDe(k).getDay())

export type NovaReserva = Pick<Reserva, "espaco" | "data" | "ini" | "fim" | "pessoas">
/* devolve o motivo da recusa, ou vazio quando pode */
export function recusaReserva(d: DadosClube, v: Vinculo | undefined, n: NovaReserva, agora = new Date()): string {
  if (!podeUsar(v)) return "Sua associação ao clube não está ativa."
  const x = espacoDe(n.espaco)
  const hoje = chaveDia(agora)
  if (n.data < hoje || (n.data === hoje && n.ini <= horaAgora(agora))) return "Esse horário já começou. Escolha outro."
  if (n.data > somaDias(hoje, REGRAS.diasAntes)) return `As reservas abrem ${REGRAS.diasAntes} dias antes.`
  if (n.pessoas < 1 || n.pessoas > x.cabem) return `Cabem até ${x.cabem} pessoas.`
  const hs = horariosDe(d, v!.clube, n.espaco, n.data, agora).filter((y) => y.ini >= n.ini && y.fim <= n.fim)
  if (hs[0]?.ini !== n.ini || hs.at(-1)?.fim !== n.fim || hs.some((y) => y.estado !== "livre")) return "Esse horário acabou de ser ocupado. Escolha outro."
  const minhas = d.reservas.filter((r) => vale(r) && !passou(r, agora))
  if (minhas.some((r) => r.data === n.data && cruza(r, n))) return "Você já tem uma reserva nesse horário."
  if (minhas.length >= REGRAS.futuras) return `Você já tem ${REGRAS.futuras} reservas marcadas. Cancele uma ou espere uma passar.`
  if (d.reservas.filter((r) => vale(r) && semanaDe(r.data) === semanaDe(n.data)).length >= REGRAS.porSemana) return `O clube aceita ${REGRAS.porSemana} reservas por semana. Escolha um dia de outra semana.`
  return ""
}
export const podeCancelar = (r: Reserva, agora = new Date()) => instante(r.data, r.ini) - agora.getTime() >= REGRAS.horasCancelar * 3600000

/* a cota conta pelo mês da visita */
export const usados = (d: DadosClube, dia: string) => d.convites.filter((c) => c.estado === "ativo" && c.data.slice(0, 7) === dia.slice(0, 7)).length
export const restam = (d: DadosClube, v: Vinculo, dia: string) => Math.max(0, categoriaDe(v.categoria).convites - usados(d, dia))
export function recusaConvite(d: DadosClube, v: Vinculo | undefined, n: Pick<Convite, "nome" | "data" | "ligado">, agora = new Date()): string {
  if (!v || !podeUsar(v)) return "Sua associação ao clube não está ativa."
  if (n.data < chaveDia(agora)) return "Escolha um dia a partir de hoje."
  if (n.data > somaDias(chaveDia(agora), REGRAS.diasAntes)) return `Escolha um dia nos próximos ${REGRAS.diasAntes} dias.`
  if (!restam(d, v, n.data)) return `Seus convites de ${nomeDoMes(n.data)} acabaram.`
  const teto = Math.min(REGRAS.porReserva, categoriaDe(v.categoria).convites)
  if (n.ligado.startsWith("r:") && d.convites.filter((c) => c.estado === "ativo" && c.ligado === n.ligado).length >= teto) return `Cada reserva aceita até ${teto} convidados.`
  return ""
}

export const recusaIdade = (t: Turma, idade: number) => (idade < t.de || idade > t.ate ? `Turma para ${t.publico.toLowerCase()}` : "")
export const vagasDaTurma = (t: Turma, d: DadosClube) => t.vagas - t.ocupadas - d.inscricoes.filter((i) => i.turma === t.id && i.estado === "dentro").length
export const vagasDoEvento = (x: Evento, d: DadosClube) => x.vagas - x.ocupadas - (d.presencas[x.id]?.length || 0)

/* só letras e números que não se confundem; não diz nada sobre a pessoa */
export function codigoNovo() {
  const letras = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
  const n = crypto.getRandomValues(new Uint32Array(8))
  const t = Array.from(n, (x) => letras[x % letras.length]).join("")
  return t.slice(0, 4) + "-" + t.slice(4)
}
export const protocoloNovo = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))

/* ---------- Pontos de partida ---------- */
export function dadosNovos(cheio = false, hoje = hojeE()): DadosClube {
  return {
    base: hoje,
    reservas: cheio
      ? [
          { id: "r-exemplo", espaco: "quadra", data: somaDias(hoje, 3), ini: "19:00", fim: "20:00", pessoas: 10, estado: "confirmada" },
          { id: "r-passada", espaco: "bosque", data: somaDias(hoje, -12), ini: "10:00", fim: "15:00", pessoas: 14, estado: "confirmada" },
        ]
      : [],
    convites: [],
    presencas: {},
    inscricoes: cheio ? [{ turma: "natacao", quem: "clara", estado: "dentro" }] : [],
    lidos: ["convites"],
    mensagens: [],
    jogos: [],
    abertas: {},
    carrinho: {},
    pedidos: [],
    pagas: [],
    pagando: [],
  }
}
export type Simulacao = "um" | "dois" | "nenhum" | "analise" | "vencido"
export function simular(s: Simulacao, hoje = hojeE()): EstadoClube {
  const lago: Vinculo = { clube: "lago", categoria: "ativa", numero: "004821", validade: somaDias(hoje, 210), estado: "ativo" }
  if (s === "nenhum") return { atual: "", vinculos: [], dados: {} }
  if (s === "analise") return { atual: "", vinculos: [{ ...lago, numero: "", validade: "", estado: "analise", pedido: { protocolo: protocoloNovo(), em: Date.now() - 86400000 } }], dados: {} }
  if (s === "vencido") return { atual: "lago", vinculos: [{ ...lago, validade: somaDias(hoje, -13) }], dados: { lago: { ...dadosNovos(true, hoje), reservas: dadosNovos(true, hoje).reservas.slice(1) } } }
  const dados: Record<string, DadosClube> = { lago: dadosNovos(true, hoje) }
  if (s === "um") return { atual: "lago", vinculos: [lago], dados }
  return { atual: "lago", vinculos: [lago, { clube: "serra", categoria: "ativa", numero: "001307", validade: somaDias(hoje, 95), estado: "ativo" }], dados: { ...dados, serra: dadosNovos(false, hoje) } }
}
export const clubeInicial = (): EstadoClube => simular("um")
/* os exemplos envelheceram: os eventos já passaram e tudo recomeça a partir de hoje */
export function renovarExemplos(c: EstadoClube, hoje = hojeE()): EstadoClube {
  if (!c || !Array.isArray(c.vinculos) || !c.dados) return clubeInicial()
  const dados = Object.fromEntries(Object.entries(c.dados).map(([k, d]) => [k, d?.base && d.base <= hoje && somaDias(d.base, 7) >= hoje ? d : dadosNovos(k === "lago", hoje)]))
  return { ...c, dados }
}
