import { escopoDaConta } from "@/src/sessao/cache"

/**
 * Roda uma operação da fila da Minha Mudança presa ao escopo de quem abriu a
 * tela: antes de enviar e antes de entregar a resposta confere que a conta
 * ainda é a mesma. Nada da conta anterior é enviado na sessão seguinte.
 *
 * Na mesma conta, a falha avisa mesmo depois de a tela sair; o aviso de
 * conclusão só aparece com a tela ainda montada.
 */
export async function executarEnvioDaConta<T>({
  escopoDoEnvio,
  requisicao,
  aoResponder,
  aoFalhar,
  aoConcluir,
  estaNaTela = () => true,
  escopoAtual = escopoDaConta,
}: {
  escopoDoEnvio: string
  requisicao: () => Promise<T>
  aoResponder: (resposta: T) => void
  aoFalhar: (erro: unknown) => void
  aoConcluir?: (() => void) | undefined
  estaNaTela?: (() => boolean) | undefined
  escopoAtual?: (() => string) | undefined
}): Promise<T | null> {
  if (escopoAtual() !== escopoDoEnvio) return null
  try {
    const resposta = await requisicao()
    if (escopoAtual() !== escopoDoEnvio) return null
    aoResponder(resposta)
    if (estaNaTela()) aoConcluir?.()
    return resposta
  } catch (erro) {
    if (escopoAtual() !== escopoDoEnvio) return null
    aoFalhar(erro)
    return null
  }
}
