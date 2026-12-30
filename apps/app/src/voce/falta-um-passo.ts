import type { StatusDaVerificacao } from "@/src/entrada/servidor"
import { useSessao } from "@/src/sessao/useSessao"
import type { Nivel } from "./verificacao"

/** O que cada ação do nível 2 diz em "Falta um passo para ...". */
export const ACOES_DO_NIVEL_DOIS = {
  anunciar: "anunciar",
  conversar: "conversar em particular",
  convidar: "convidar a família",
  negocio: "criar a página do seu negócio",
  assumir: "assumir este negócio",
} as const

export type AcaoDoNivelDois = keyof typeof ACOES_DO_NIVEL_DOIS

export type CaminhoDaConfirmacao = "email" | "documento" | "vinculo"

/**
 * O nível atual quando ele ainda não chega ao 2; `null` libera a tela. Sem a sessão lida não
 * segura ninguém: quem decide é sempre o servidor.
 */
export function useFaltaUmPasso(): 0 | 1 | null {
  const sessao = useSessao().data
  if (sessao?.estado !== "conta" || sessao.nivel === 2) return null
  return sessao.nivel
}

export type PassoQueFalta = Readonly<{
  titulo: string
  descricao: string
  caminhos: readonly CaminhoDaConfirmacao[]
}>

/** O que falta, em uma frase, e só os caminhos que a Verificação oferece agora. */
export function passoQueFalta(
  acao: AcaoDoNivelDois,
  nivel: Nivel,
  documento: StatusDaVerificacao["documento"],
): PassoQueFalta {
  const fazer = ACOES_DO_NIVEL_DOIS[acao]
  if (nivel === 0) {
    return {
      titulo: `Falta um passo para ${fazer}`,
      descricao: "Confirme seu vínculo militar com o CPF ou um documento.",
      caminhos: ["vinculo"],
    }
  }
  if (documento === "in_review") {
    return {
      titulo: "Estamos conferindo seu documento",
      descricao: `Quando for aprovado, você recebe um aviso e já pode ${fazer}. Se preferir, confirme agora pelo e-mail funcional.`,
      caminhos: ["email"],
    }
  }
  return {
    titulo: `Falta um passo para ${fazer}`,
    descricao:
      "Seu CPF já deixa você perguntar e responder. Para isto, confirme também que você é militar.",
    caminhos: ["email", "documento"],
  }
}

/** O que a Verificação recebe de quem mandou para lá: o caminho escolhido e para onde voltar. */
export function estadoParaConfirmar(
  caminho: CaminhoDaConfirmacao,
  depois: string,
): Record<string, unknown> {
  return { confirmarPor: caminho, continuarEm: depois }
}

export function lerEstadoParaConfirmar(estado: unknown): {
  comDocumento: boolean
  continuarEm: string | null
} {
  const dados = (typeof estado === "object" && estado !== null ? estado : {}) as {
    confirmarPor?: unknown
    continuarEm?: unknown
  }
  const destino = dados.continuarEm
  return {
    comDocumento: dados.confirmarPor === "documento",
    // Só endereço do próprio app: barra única, sem barra invertida.
    continuarEm:
      typeof destino === "string" && /^\/(?![/\\])[^\\]*$/.test(destino) ? destino : null,
  }
}
