import { telefoneE164 } from "@/src/meu-negocio/partes"

/**
 * F07 — o contato que a pessoa escolheu para a sugestão: um só, da agenda, colado de uma
 * conversa ou de um arquivo .vcf. Tudo é lido no aparelho e fica só no estado da tela.
 */
export type ContatoEscolhido = Readonly<{ nome: string; telefone: string }>

export const ARQUIVO_DE_CONTATO_MAX = 1024 * 1024

const NOME_MAX = 80

function arrumar(texto: string): string {
  const limpo = texto
    .replace(/[*_~]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s:,;.–-]+|[\s:,;(–-]+$/g, "")
    .trim()
  return [...limpo].slice(0, NOME_MAX).join("")
}

function doQuotedPrintable(valor: string): string {
  try {
    return decodeURIComponent(valor.replace(/%/g, "%25").replace(/=([0-9A-F]{2})/gi, "%$1"))
  } catch {
    return ""
  }
}

function doArquivo(texto: string): ContatoEscolhido | null {
  if (!/BEGIN:VCARD/i.test(texto)) return null
  /* o formato quebra linhas longas começando a próxima com espaço */
  const linhas = texto.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)
  const linhaDoNome = linhas.find((linha) => /^(item\d+\.)?FN[;:]/i.test(linha)) ?? ""
  const valor = linhaDoNome.slice(linhaDoNome.indexOf(":") + 1)
  const telefone = linhas
    .filter((linha) => /^(item\d+\.)?TEL[;:]/i.test(linha))
    .map((linha) => telefoneE164(linha.slice(linha.indexOf(":") + 1)))
    .find((numero) => numero !== null)
  if (telefone === undefined) return null
  return {
    nome: arrumar(
      /QUOTED-PRINTABLE/i.test(linhaDoNome)
        ? doQuotedPrintable(valor)
        : valor.replace(/\\([,;\\])/g, "$1"),
    ),
    telefone,
  }
}

/** O primeiro telefone brasileiro do texto e, se houver, o nome que veio junto. */
export function lerContato(texto: string): ContatoEscolhido | null {
  if (/BEGIN:VCARD/i.test(texto)) return doArquivo(texto)
  const doLink = /(?:wa\.me\/|[?&]phone=)\+?(\d{10,15})/i.exec(texto)?.[1]
  const escrito = (texto.match(/\+?\(?\d[\d\s().-]{8,}\d/g) ?? []).find(
    (trecho) => telefoneE164(trecho) !== null,
  )
  const telefone = telefoneE164(doLink) ?? telefoneE164(escrito)
  if (telefone === null) return null
  const nome = texto
    .replace(/https?:\/\/\S+|\S*wa\.me\/\S*/gi, "")
    .replace(escrito ?? "\u0000", "\n")
    .split("\n")
    .map(arrumar)
    .find(
      (linha) =>
        /\p{L}{2}/u.test(linha) && !/^(telefone|celular|whats\w*|contato|fone|tel)$/i.test(linha),
    )
  return { nome: nome ?? "", telefone }
}

type Agenda = {
  select: (
    campos: string[],
    opcoes: { multiple: boolean },
  ) => Promise<{ name?: string[]; tel?: string[] }[]>
}

/** O seletor de um contato do navegador (Chrome no Android); nos outros, `null`. */
export function agendaDoAparelho(): Agenda | null {
  if (typeof window === "undefined" || typeof navigator === "undefined") return null
  const contatos = (navigator as unknown as { contacts?: Agenda }).contacts
  return contatos !== undefined && "ContactsManager" in window && window.top === window.self
    ? contatos
    : null
}

/** Abre a agenda para UM contato; ela nunca é lida inteira. `null` = fechou sem escolher. */
export async function escolherDaAgenda(
  agenda: Agenda,
): Promise<ContatoEscolhido | "sem-telefone" | null> {
  const [contato] = await agenda.select(["name", "tel"], { multiple: false })
  if (contato === undefined) return null
  const telefone = (contato.tel ?? []).map(telefoneE164).find((numero) => numero !== null)
  if (telefone === undefined) return "sem-telefone"
  return { nome: arrumar(contato.name?.[0] ?? ""), telefone }
}

const semAcento = (texto: string) =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase()

/** O negócio que já está na cidade com o mesmo nome, sem ligar para acento ou caixa. */
export function comMesmoNome<T extends Readonly<{ nome: string }>>(
  negocios: readonly T[],
  nome: string,
): T | undefined {
  const procurado = semAcento(nome)
  return procurado.length < 3
    ? undefined
    : negocios.find((negocio) => semAcento(negocio.nome) === procurado)
}
