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

/** O link do WhatsApp com a mensagem que a pessoa revisou, codificada como texto do link. */
export function linkDoWhatsApp(e164: string | null, mensagem: string): string | null {
  const contato = contatoDoNegocio(e164)
  if (contato === null || contato.tipo !== "whatsapp") return null
  const texto = mensagem.trim()
  return texto === "" ? contato.href : `${contato.href}?text=${encodeURIComponent(texto)}`
}
