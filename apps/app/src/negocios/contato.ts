import { contatoDoNegocio, formatarTelefone, type Negocio } from "@/lib/dados/negocios"

/** Um telefone da ficha, já com a ação que o tipo dele permite. */
export type ContatoDaFicha = Readonly<{
  telefone: string
  visivel: string
  tipo: "whatsapp" | "ligar"
  href: string
  rotulo: string
}>

/** Telefone principal e secundário, quando existem e o formato vale; nunca inventa contato. */
export function contatosDaFicha(
  negocio: Pick<Negocio, "telefone" | "telefoneSecundario">,
): readonly ContatoDaFicha[] {
  const vistos = new Set<string>()
  return [negocio.telefone, negocio.telefoneSecundario].flatMap((telefone) => {
    if (telefone === null || vistos.has(telefone)) return []
    const contato = contatoDoNegocio(telefone)
    const visivel = formatarTelefone(telefone)
    if (contato === null || visivel === null) return []
    vistos.add(telefone)
    return [{ telefone, visivel, tipo: contato.tipo, href: contato.href, rotulo: contato.rotulo }]
  })
}

export type SelecaoDeContato = "principal" | "secundario"

/**
 * Resolve o contato de WhatsApp selecionado na resposta ATUAL da ficha: a
 * seleção guarda só o espaço (principal ou secundário), nunca o número; se o
 * telefone saiu ou deixou de ser WhatsApp, não há contato e a folha fecha.
 */
export function contatoSelecionado(
  negocio: Pick<Negocio, "telefone" | "telefoneSecundario">,
  selecao: SelecaoDeContato | null,
): ContatoDaFicha | null {
  if (selecao === null) return null
  const telefone = selecao === "principal" ? negocio.telefone : negocio.telefoneSecundario
  if (telefone === null) return null
  const contato = contatosDaFicha(negocio).find((item) => item.telefone === telefone)
  return contato?.tipo === "whatsapp" ? contato : null
}

/** O link do WhatsApp com a mensagem que a pessoa revisou, codificada como texto do link. */
export function linkDoWhatsApp(e164: string | null, mensagem: string): string | null {
  const contato = contatoDoNegocio(e164)
  if (contato === null || contato.tipo !== "whatsapp") return null
  const texto = mensagem.trim()
  return texto === "" ? contato.href : `${contato.href}?text=${encodeURIComponent(texto)}`
}

/** A mensagem inicial da ficha, que a pessoa pode editar antes de abrir o WhatsApp. */
export function mensagemInicial(nome: string): string {
  return `Oi! Vi o negócio ${nome} no Bivaque e quero saber mais.`
}
