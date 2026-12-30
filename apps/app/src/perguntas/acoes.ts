import { MOTIVOS_DA_DENUNCIA } from "@/lib/dados/denuncias"
import type { PerguntaDaConversa, RespostaDaConversa } from "@/lib/dados/perguntas"

/**
 * Quem pode o quê na conversa. O servidor decide de verdade; estas funções
 * apenas evitam oferecer um botão que o servidor recusaria.
 */

export type AcaoNoMenu = "editar" | "excluir" | "denunciar"

export function acoesDoMenuDaPergunta(
  pergunta: Pick<PerguntaDaConversa["pergunta"], "propria">,
): readonly AcaoNoMenu[] {
  return pergunta.propria ? ["editar", "excluir"] : ["denunciar"]
}

export function acoesDoMenuDaResposta(
  resposta: Pick<RespostaDaConversa, "propria" | "removida">,
): readonly AcaoNoMenu[] {
  if (resposta.removida) return []
  return resposta.propria ? ["editar", "excluir"] : ["denunciar"]
}

export function rotuloDaAcao(acao: AcaoNoMenu, alvo: "pergunta" | "resposta"): string {
  if (acao === "editar") return alvo === "pergunta" ? "Editar pergunta" : "Editar resposta"
  if (acao === "excluir") return alvo === "pergunta" ? "Excluir pergunta" : "Excluir resposta"
  return alvo === "pergunta" ? "Denunciar pergunta" : "Denunciar resposta"
}

export function podeReabrir(
  pergunta: Pick<PerguntaDaConversa["pergunta"], "propria" | "resolvida">,
): boolean {
  return pergunta.propria && pergunta.resolvida
}

export function podeResolverSemResposta(
  pergunta: Pick<PerguntaDaConversa["pergunta"], "propria" | "resolvida">,
): boolean {
  return pergunta.propria && !pergunta.resolvida
}

export function podeMarcarResolvida(
  pergunta: Pick<PerguntaDaConversa["pergunta"], "propria" | "resolvida">,
  resposta: Pick<RespostaDaConversa, "removida">,
): boolean {
  return pergunta.propria && !pergunta.resolvida && !resposta.removida
}

export function nomeDoAutor(autor: string, propria: boolean): string {
  if (propria) return "Você"
  return autor.trim() === "" ? "Alguém da cidade" : autor
}

/**
 * De quem é o perfil que o nome abre. `null` deixa o nome como texto: conteúdo
 * próprio, resposta removida, nome que o servidor não deu ou autoria sem id.
 */
export function perfilDoAutor(
  item: Readonly<{ autor: string; autorId: string; propria: boolean; removida?: boolean }>,
): string | null {
  if (item.propria || item.removida === true || item.autor.trim() === "") return null
  return item.autorId === "" ? null : item.autorId
}

/** O formulário de denúncia manda o rótulo; a API espera o motivo da lista fechada. */
export function motivoDaDenuncia(rotulo: string): string {
  return MOTIVOS_DA_DENUNCIA.find((item) => item.rotulo === rotulo)?.valor ?? "outro"
}

export function rotulosDosMotivos(): readonly string[] {
  return MOTIVOS_DA_DENUNCIA.map((item) => item.rotulo)
}
