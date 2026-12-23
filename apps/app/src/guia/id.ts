/** Id no formato que as rotas do Guia aceitam (UUID RFC 4122). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function ehIdDoGuia(valor: string): boolean {
  return UUID.test(valor)
}
