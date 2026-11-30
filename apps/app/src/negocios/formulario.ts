import { FalhaDaApi } from "@/lib/api/cliente"

export function validarPedido(descricao: string, quando: string, cep = ""): string | null {
  if (descricao.trim() === "") return "Descreva o que você precisa."
  if (descricao.trim().length > 500) return "A descrição passa de 500 caracteres."
  if (quando.trim().length > 120) return "O prazo desejado passa de 120 caracteres."
  // O CEP é opcional (LOC-IMPL L2): vazio passa, preenchido tem que ter os oito
  // dígitos. Mesma régua do servidor (`validateRequestCep`), sem minlength nativo.
  const digitos = cep.replace(/\D/g, "")
  if (digitos.length !== 0 && digitos.length !== 8) return "Informe os oito dígitos do CEP."
  return null
}

/**
 * A distância como o servidor a calcula: metros arredondados à centena, do ponto
 * de vista de quem lê. "3,1 km" — nunca mais preciso do que o dado é.
 */
export function textoDaDistancia(metros: number): string {
  return `${(metros / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`
}

export function mensagemDoPedido(falha: unknown): string {
  if (falha instanceof FalhaDaApi) {
    if (falha.mensagem !== null) return falha.mensagem
    if (falha.codigo === "sem-sessao") return "Entre de novo para enviar seu pedido."
    if (falha.codigo === "recusado") return "Sua conta não pode enviar um pedido a este negócio."
    if (falha.codigo === "nao-encontrado") return "Este negócio não está mais disponível."
  }
  return "Não foi possível confirmar o pedido agora. Seu texto continua aqui — tente novamente."
}

/** Cancelar/encerrar: o estado decidido no banco é a verdade, e a frase diz isso. */
export function mensagemDaAcao(falha: unknown): string {
  if (falha instanceof FalhaDaApi) {
    if (falha.mensagem !== null) return falha.mensagem
    if (falha.codigo === "sem-sessao") return "Entre de novo para continuar."
    if (falha.codigo === "conflito") return "Este pedido já mudou de situação. Recarregue a tela."
    if (falha.codigo === "recusado") return "Só quem participa do pedido pode fazer isso."
  }
  return "Não foi possível concluir agora. Tente novamente."
}

/** A ficha e o catálogo do Meu negócio (mesmos limites da validação do servidor). */
export function validarFicha(nome: string, categoria: string, descricao: string): string | null {
  if (nome.trim().length < 2 || nome.trim().length > 80)
    return "O nome do negócio precisa ter entre 2 e 80 caracteres."
  if (categoria === "") return "Escolha uma categoria."
  if (descricao.trim().length > 800) return "A descrição passa de 800 caracteres."
  return null
}

export function validarServico(titulo: string, descricao: string): string | null {
  if (titulo.trim().length < 2 || titulo.trim().length > 120)
    return "O título precisa ter entre 2 e 120 caracteres."
  if (descricao.trim().length > 600) return "A descrição passa de 600 caracteres."
  return null
}

const EM_REAIS_COM_CENTAVOS = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
})
/** O teto do preço de referência, o mesmo da coluna: R$ 1.000.000,00. */
const PRECO_MAXIMO_EM_CENTAVOS = 100_000_000

/** Preço de referência em BRL, com centavos: 2590 vira "R$ 25,90". */
export function precoEmReais(centavos: number): string {
  return EM_REAIS_COM_CENTAVOS.format(centavos / 100).replace(/\u00a0/g, " ")
}

/**
 * O preço digitado em reais ("25,90", "R$ 1.200", "80") em centavos. Vazio é "sob
 * consulta" (`null`); texto que não é dinheiro é `"invalido"` — nunca um zero silencioso.
 */
export function centavosDoTexto(texto: string): number | null | "invalido" {
  const limpo = texto.replace(/^\s*R\$/i, "").trim()
  if (limpo === "") return null
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(limpo)) return "invalido"
  const [inteiros = "", decimais = ""] = limpo.replaceAll(".", "").split(",")
  const centavos = Number(inteiros) * 100 + Number(decimais.padEnd(2, "0"))
  return centavos > PRECO_MAXIMO_EM_CENTAVOS ? "invalido" : centavos
}

/** O valor de um preço para o campo de edição: 2590 vira "25,90"; nulo vira vazio. */
export function precoParaCampo(centavos: number | null): string {
  if (centavos === null) return ""
  return (centavos / 100).toFixed(2).replace(".", ",")
}

export function validarPreco(texto: string): string | null {
  return centavosDoTexto(texto) === "invalido"
    ? "Informe o preço em reais, como 25,90, ou deixe em branco."
    : null
}

/** Bairros digitados separados por vírgula ou quebra de linha, sem vazios nem repetidos. */
export function bairrosDoTexto(texto: string): string[] {
  const vistos = new Set<string>()
  const lista: string[] = []
  for (const bruto of texto.split(/[,\n;]/)) {
    const bairro = bruto.trim().replace(/\s+/g, " ")
    if (bairro === "" || vistos.has(bairro.toLowerCase())) continue
    vistos.add(bairro.toLowerCase())
    lista.push(bairro)
  }
  return lista
}

/** Horário até 240 caracteres; até 20 bairros de 2 a 60 caracteres (régua do banco). */
export function validarDetalhes(horario: string, bairrosTexto: string): string | null {
  if (horario.trim().length > 240) return "O horário passa de 240 caracteres."
  const bairros = bairrosDoTexto(bairrosTexto)
  if (bairros.length > 20) return "Informe até 20 bairros."
  if (bairros.some((bairro) => bairro.length < 2 || bairro.length > 60))
    return "Cada bairro precisa ter entre 2 e 60 caracteres."
  return null
}

export function validarNota(texto: string): string | null {
  const limpo = texto.trim()
  if (limpo.length < 3 || limpo.length > 500) return "Escreva uma nota de 3 a 500 caracteres."
  return null
}

/**
 * A data da nota por extenso curto: "30 de nov. de 2026". Sem hora, sem autor.
 *
 * Usa o fuso do APARELHO (a pessoa lê o dia do lugar onde está). A nota de outra pessoa chega
 * do servidor como meio-dia de Brasília, então cai no mesmo dia em qualquer fuso do Brasil; a
 * própria chega com a hora real e mostra o dia no fuso de quem a lê.
 */
export function dataDaNota(iso: string): string {
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return ""
  return data.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" })
}

export function mensagemDaNota(falha: unknown): string {
  if (falha instanceof FalhaDaApi) {
    if (falha.mensagem !== null) return falha.mensagem
    if (falha.codigo === "sem-sessao") return "Entre de novo para deixar uma nota."
    if (falha.codigo === "recusado") return "Só membros da cidade do negócio podem deixar uma nota."
    if (falha.codigo === "limite") return "Você já deixou notas demais por agora."
  }
  return "Não foi possível concluir agora. Seu texto continua aqui — tente novamente."
}

export function mensagemDaFicha(falha: unknown): string {
  if (falha instanceof FalhaDaApi) {
    if (falha.mensagem !== null) return falha.mensagem
    if (falha.codigo === "sem-sessao") return "Entre de novo para gerenciar seu negócio."
    if (falha.codigo === "conflito") return "Sua página de negócio já existe."
  }
  return "Não foi possível salvar agora. Seus dados continuam preenchidos; tente novamente."
}

export const SITUACOES_DO_PEDIDO = {
  open: "Em aberto",
  in_conversation: "Em conversa",
  closed: "Encerrado",
  cancelled: "Cancelado",
} as const
