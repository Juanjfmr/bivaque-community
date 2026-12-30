/**
 * O pedido que o familiar manda ao militar. Segue o convite que existe: quem convida precisa da
 * conta confirmada (e-mail funcional ou documento), convida pelo e-mail do familiar e não vê a
 * chave, que vai só para o e-mail convidado.
 */
export function mensagemDoPedidoDeConvite(email: string): string {
  const endereco = email.trim()
  return [
    "Oi! Quero entrar no Bivaque, o app das famílias militares, e preciso do seu convite.",
    "Entre com seu e-mail ou Google e confirme seu CPF e seu e-mail funcional, ou um documento.",
    `Depois toque em Você, em Chave Familiar, e convide ${endereco === "" ? "o meu e-mail" : `este e-mail: ${endereco}`}`,
    "A chave chega direto para mim.",
  ].join("\n")
}
