import type { MinhaFicha } from "@/lib/dados/negocios"
import { formatarTelefone } from "@/lib/dados/negocios"
import type { AtendimentoDoNegocio, ContaDoNegocio } from "@/lib/dados/prestador"
import type { NomeIcone } from "@/src/ds/componentes/Icon"
import { contar } from "@/src/ds/textos"
import { diaPorExtenso, modosDe, textoDoPagamento } from "@/src/negocios/atendimento"
import { validarPreco } from "@/src/negocios/formulario"
import { telefoneDaSugestaoValido } from "@/src/negocios/sugestao"

// F07 — "Meu negócio": as partes da página do próprio membro. Tudo aqui é
// regra pura: o progresso, o resumo de cada parte e as réguas de validação
// que espelham as rotas `/api/app/negocio/**` e `/api/app/prestador/**`.

export type ParteId =
  | "ficha"
  | "servicos"
  | "fotos"
  | "horario"
  | "bairros"
  | "atendimento"
  | "pagamento"
  | "telefone"
  | "ferias"
  | "alcance"

export type Parte = Readonly<{
  id: ParteId
  icone: NomeIcone
  nome: string
  titulo: string
  ajuda: string
  /** entra na conta do progresso da página */
  progresso: boolean
}>

/** O conteúdo da página, do que mais ajuda a família a decidir para o que menos ajuda. */
export const PARTES_DA_PAGINA: readonly Parte[] = [
  {
    id: "fotos",
    icone: "photo_library",
    nome: "Fotos do trabalho",
    titulo: "Mostre seu trabalho",
    ajuda: "Escolha um trabalho pronto de que você se orgulha.",
    progresso: true,
  },
  {
    id: "servicos",
    icone: "list",
    nome: "O que você faz",
    titulo: "O que você faz?",
    ajuda: "Um serviço por item, com preço se você quiser.",
    progresso: true,
  },
  {
    id: "horario",
    icone: "schedule",
    nome: "Horário",
    titulo: "Quando você atende?",
    ajuda: "Com o horário, você aparece em “Atendem agora”.",
    progresso: true,
  },
  {
    id: "bairros",
    icone: "location_on",
    nome: "Bairros atendidos",
    titulo: "Em que bairros você atende?",
    ajuda: "Onde você atende ou retira.",
    progresso: true,
  },
  {
    id: "atendimento",
    icone: "handshake",
    nome: "Como atende",
    titulo: "Como você atende?",
    ajuda: "Marque tudo o que vale para o seu negócio.",
    progresso: true,
  },
  {
    id: "pagamento",
    icone: "payments",
    nome: "Pagamento",
    titulo: "Como as famílias pagam?",
    ajuda: "Assim ninguém precisa perguntar.",
    progresso: true,
  },
  {
    id: "ficha",
    icone: "edit",
    nome: "Apresentação",
    titulo: "Apresente seu negócio",
    ajuda: "Nome, categoria e duas ou três frases, como você falaria a um cliente.",
    progresso: true,
  },
]

/** O que muda no dia a dia: fica no cartão de avisos e não conta no progresso. */
export const AJUSTES_DA_PAGINA: readonly Parte[] = [
  {
    id: "telefone",
    icone: "smartphone",
    nome: "Telefone do WhatsApp",
    titulo: "Telefone de contato",
    ajuda: "O número que aparece na página e se ele é público.",
    progresso: false,
  },
  {
    id: "ferias",
    icone: "flight",
    nome: "Férias ou pausa",
    titulo: "Quando você volta?",
    ajuda: "Sua página continua no ar, com o aviso da volta.",
    progresso: false,
  },
  {
    id: "alcance",
    icone: "map",
    nome: "Alcance de atendimento",
    titulo: "Alcance de atendimento",
    ajuda: "Ligue ou desligue sua presença na busca da cidade.",
    progresso: false,
  },
]

/**
 * O alcance só existe para conta de prestador: `/api/app/prestador/atendimento`
 * recusa a conta de membro, então a parte não vira botão sem efeito.
 */
export function partesDaConta(tipo: "membro" | "prestador" | undefined): readonly Parte[] {
  const ajustes =
    tipo === "prestador"
      ? AJUSTES_DA_PAGINA
      : AJUSTES_DA_PAGINA.filter((parte) => parte.id !== "alcance")
  return [...ajustes, ...PARTES_DA_PAGINA]
}

export type Complemento = Readonly<{
  conta?: ContaDoNegocio | undefined
  atendimento?: AtendimentoDoNegocio | undefined
}>

/** `true` quando a parte já tem o que a página mostra. */
export function partePreenchida(
  id: ParteId,
  ficha: MinhaFicha,
  complemento: Complemento = {},
): boolean {
  switch (id) {
    case "ficha":
      return (ficha.descricao ?? "").trim() !== ""
    case "servicos":
      return ficha.servicos.length > 0
    case "fotos":
      return ficha.fotos.length > 0
    case "horario":
      return (ficha.horario ?? "").trim() !== ""
    case "bairros":
      return ficha.bairros.length > 0
    case "atendimento":
      return modosDe(ficha.modos).length > 0
    case "pagamento":
      return textoDoPagamento(ficha.pagamentos) !== ""
    case "ferias":
      return (ficha.pausa?.voltaEm ?? null) !== null
    case "telefone":
      return (complemento.conta?.telefone ?? null) !== null
    case "alcance":
      return complemento.atendimento?.alcanceAtivo === true
  }
}

/** O resumo curto da parte: a linha de apoio da lista. Vazio é "falta preencher". */
export function resumoDaParte(
  id: ParteId,
  ficha: MinhaFicha,
  complemento: Complemento = {},
): string {
  switch (id) {
    case "ficha":
      return (ficha.descricao ?? "").trim()
    case "servicos": {
      const primeiro = ficha.servicos[0]
      if (primeiro === undefined) return ""
      const resto = ficha.servicos.length - 1
      return resto > 0 ? `${primeiro.titulo} e mais ${resto}` : primeiro.titulo
    }
    case "fotos":
      return ficha.fotos.length === 0 ? "" : contar(ficha.fotos.length, "foto", "fotos")
    case "horario":
      return (ficha.horario ?? "").trim()
    case "bairros": {
      const primeiro = ficha.bairros[0]
      if (primeiro === undefined) return ""
      const resto = ficha.bairros.length - 1
      return resto > 0 ? `${primeiro} e mais ${resto}` : primeiro
    }
    case "atendimento": {
      const modos = modosDe(ficha.modos)
      const primeiro = modos[0]
      if (primeiro === undefined) return ""
      return modos.length > 1 ? `${primeiro.rotulo} e mais ${modos.length - 1}` : primeiro.rotulo
    }
    case "pagamento":
      return textoDoPagamento(ficha.pagamentos)
    case "ferias": {
      const volta = ficha.pausa?.voltaEm ?? null
      return volta === null
        ? "Avise as famílias quando for viajar"
        : `Você volta em ${diaPorExtenso(volta)}`
    }
    case "telefone": {
      const telefone = complemento.conta?.telefone ?? null
      if (telefone === null) return ""
      const visivel = formatarTelefone(telefone) ?? telefone
      return complemento.conta?.telefonePublico === true
        ? `${visivel} · público`
        : `${visivel} · privado`
    }
    case "alcance": {
      const atendimento = complemento.atendimento
      if (atendimento === undefined || !atendimento.temFicha) return ""
      return atendimento.alcanceAtivo
        ? "Sua página aparece na busca"
        : "Sua página está fora da busca"
    }
  }
}

export type Progresso = Readonly<{ feitos: number; total: number }>

/** Quantas partes do conteúdo da página já estão preenchidas. */
export function progressoDaPagina(ficha: MinhaFicha): Progresso {
  const total = PARTES_DA_PAGINA.length
  const feitos = PARTES_DA_PAGINA.filter((parte) => partePreenchida(parte.id, ficha)).length
  return { feitos, total }
}

/** A primeira parte do conteúdo que ainda falta preencher, na ordem da lista. */
export function primeiraParteFaltando(ficha: MinhaFicha): Parte | undefined {
  return PARTES_DA_PAGINA.find((parte) => !partePreenchida(parte.id, ficha))
}

// ── Validação no cliente: a mesma régua do servidor ────────────────────────

export type ErrosDaFicha = Readonly<{ nome?: string; categoria?: string; descricao?: string }>

export function errosDaFicha(
  entrada: Readonly<{ nome: string; categoria: string; descricao: string }>,
  categorias: readonly Readonly<{ id: string; nome: string }>[] | null,
): ErrosDaFicha {
  const erros: { nome?: string; categoria?: string; descricao?: string } = {}
  const nome = [...entrada.nome.trim()].length
  if (nome < 2 || nome > 80) {
    erros.nome = "O nome do negócio precisa ter entre 2 e 80 caracteres."
  }
  if (entrada.categoria.trim() === "") {
    erros.categoria = "Escolha uma categoria."
  } else if (
    categorias !== null &&
    !categorias.some((categoria) => categoria.id === entrada.categoria)
  ) {
    erros.categoria = "Escolha uma categoria da lista."
  }
  if (entrada.descricao.trim().length > 800) {
    erros.descricao = "A descrição passa de 800 caracteres."
  }
  return erros
}

export function primeiroErro(erros: Readonly<Record<string, string | undefined>>): string {
  for (const valor of Object.values(erros)) if (valor !== undefined && valor !== "") return valor
  return ""
}

export type ErrosDoServico = Readonly<{ titulo?: string; descricao?: string; preco?: string }>

export function errosDoServico(
  entrada: Readonly<{ titulo: string; descricao: string; preco: string }>,
): ErrosDoServico {
  const erros: { titulo?: string; descricao?: string; preco?: string } = {}
  const titulo = entrada.titulo.trim()
  if (titulo.length < 2 || titulo.length > 120) {
    erros.titulo = "O título precisa ter entre 2 e 120 caracteres."
  }
  if (entrada.descricao.trim().length > 600) {
    erros.descricao = "A descrição passa de 600 caracteres."
  }
  const preco = validarPreco(entrada.preco)
  if (preco !== null) erros.preco = preco
  return erros
}

export function erroDoHorario(texto: string): string | null {
  return texto.trim().length > 240 ? "O horário passa de 240 caracteres." : null
}

/** Fechar o Telefone (por qualquer caminho) descarta o rascunho de "público". */
export function descartaTelefoneAoFechar(anterior: ParteId | null, atual: ParteId | null): boolean {
  return anterior === "telefone" && atual !== "telefone"
}

export function erroDoTelefone(texto: string): string | null {
  const limpo = texto.trim()
  if (limpo === "") return null
  return telefoneDaSugestaoValido(limpo)
    ? null
    : "Use o telefone com DDD, como (92) 98888-7777, ou o 0800."
}

/**
 * O E.164 que a rota de conta grava (`private.phone_e164`): mesma régua de
 * `@bivaque/domain`, reproduzida aqui porque o app não depende desse pacote.
 */
export function telefoneE164(valor: string | null | undefined): string | null {
  if (valor === null || valor === undefined) return null
  let digitos = valor.replace(/\D/g, "")
  if (digitos === "") return null
  if (digitos.startsWith("55") && (digitos.length === 12 || digitos.length === 13)) {
    digitos = digitos.slice(2)
  }
  const semZero = /^0(\d{10,11})$/.exec(digitos)
  if (semZero !== null) digitos = semZero[1] ?? digitos
  if (
    /^[1-9]{2}9\d{8}$/.test(digitos) ||
    /^[1-9]{2}[2-5]\d{7}$/.test(digitos) ||
    /^800\d{7}$/.test(digitos)
  )
    return `+55${digitos}`
  return null
}
