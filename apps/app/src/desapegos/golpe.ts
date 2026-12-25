export type AlertaDeGolpe = Readonly<{ titulo: string; texto: string }>

/** O cuidado certo para cada lado: quem vende, quem compra e quem recebe doação. */
export function alertaDeGolpe(anuncio: {
  meu: boolean
  precoCents: number | null
  status: string
}): AlertaDeGolpe | null {
  const doacao = anuncio.precoCents === 0
  if (anuncio.meu) {
    if (anuncio.status === "sold" || anuncio.status === "closed" || doacao) return null
    return {
      titulo: "Entregue só com o dinheiro na conta",
      texto: "Confira o Pix no aplicativo do seu banco. Foto de comprovante pode ser falsa.",
    }
  }
  if (doacao) {
    return {
      titulo: "Doação não tem taxa",
      texto: "Se pedirem dinheiro para reservar ou entregar, não pague.",
    }
  }
  return {
    titulo: "Veja antes de pagar",
    texto:
      "Pague só depois de ver o item de perto, na retirada. Não mande sinal nem Pix para reservar.",
  }
}
