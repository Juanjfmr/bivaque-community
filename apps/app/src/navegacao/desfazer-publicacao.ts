import type { NovoAviso } from "@/src/ds"

/**
 * O Desfazer de quem acabou de publicar: exclui no servidor e só depois tira da
 * tela. Se o servidor recusar, a publicação continua no ar e a pessoa fica sabendo.
 */
export async function desfazerPublicacao(opcoes: {
  excluir: () => Promise<unknown>
  /** Sai da tela do que foi publicado, se ela ainda estiver aberta, e limpa o cache. */
  sair: () => unknown
  avisar: (aviso: NovoAviso) => void
  desfeito: string
  mensagem: (falha: unknown) => string
}): Promise<boolean> {
  try {
    await opcoes.excluir()
  } catch (falha) {
    opcoes.avisar({ texto: opcoes.mensagem(falha), tipo: "erro" })
    return false
  }
  await opcoes.sair()
  opcoes.avisar({ texto: opcoes.desfeito })
  return true
}
