/** Id no formato que as rotas do servidor aceitam (UUID RFC 4122); nada de pedido com id torto. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function ehIdDeNegocio(valor: string): boolean {
  return UUID.test(valor)
}
