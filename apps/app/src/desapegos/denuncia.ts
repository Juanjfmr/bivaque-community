import { FalhaDaApi } from "@/lib/api/cliente"
import { EXPLICACAO_MAX, MOTIVOS_DO_ANUNCIO } from "@/lib/dados/denuncias"

/** Contrato da denúncia de anúncio: motivos próprios, que o servidor só aceita neste alvo. */
export const NOTA_MAXIMA = EXPLICACAO_MAX
export const ROTULOS_DOS_MOTIVOS_DO_ANUNCIO = MOTIVOS_DO_ANUNCIO.map((item) => item.rotulo)
export const DENUNCIA_ENVIADA = "Recebemos sua denúncia. Vamos analisar."
const TEXTO_PADRAO = "Não foi possível enviar a denúncia. Tente de novo."

/** O rótulo escolhido na folha vira o motivo fechado que a API espera. */
export function motivoDaDenunciaDoAnuncio(rotulo: string): string {
  return MOTIVOS_DO_ANUNCIO.find((item) => item.rotulo === rotulo)?.valor ?? "outro"
}

/** O que a tela mostra (ou faz) quando o envio da denúncia falha. */
export type FalhaDaDenuncia =
  | Readonly<{ tipo: "saiu-do-ar" }>
  | Readonly<{ tipo: "ja-denunciado"; texto: string }>
  | Readonly<{ tipo: "sem-conexao"; texto: string }>
  | Readonly<{ tipo: "sessao-vencida"; texto: string }>
  | Readonly<{ tipo: "sem-permissao"; texto: string }>
  | Readonly<{ tipo: "outra"; texto: string }>

export function falhaDaDenuncia(falha: unknown): FalhaDaDenuncia {
  if (!(falha instanceof FalhaDaApi)) return { tipo: "outra", texto: TEXTO_PADRAO }
  if (falha.codigo === "sem-sessao") {
    return { tipo: "sessao-vencida", texto: "Sua sessão expirou. Entre de novo para continuar." }
  }
  if (falha.codigo === "rede") {
    return { tipo: "sem-conexao", texto: "Sem conexão. Confira a internet e tente de novo." }
  }
  if (falha.codigo === "nao-encontrado" || falha.motivoDoServidor === "alvo-invalido") {
    return { tipo: "saiu-do-ar" }
  }
  if (falha.motivoDoServidor === "ja-denunciado") {
    return {
      tipo: "ja-denunciado",
      texto: "Você já denunciou este anúncio. A denúncia anterior segue em análise.",
    }
  }
  if (falha.codigo === "recusado" || falha.motivoDoServidor === "proprio-conteudo") {
    return {
      tipo: "sem-permissao",
      texto: falha.mensagem ?? "Sua conta não pode denunciar este anúncio.",
    }
  }
  if (falha.codigo === "limite") {
    return { tipo: "outra", texto: "Muitas tentativas seguidas. Espere um pouco." }
  }
  return { tipo: "outra", texto: falha.mensagem ?? TEXTO_PADRAO }
}
