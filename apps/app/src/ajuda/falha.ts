import { FalhaDaApi } from "@/lib/api/cliente"

const INDISPONIVEL = "O serviço está indisponível agora. Tente de novo em instantes."
const LIMITE = "Muitas tentativas seguidas. Espere um pouco e tente de novo."
const SEM_SESSAO = "Sua sessão expirou. Entre de novo para continuar."
const CPF_NO_TEXTO = "Não escreva CPF no texto do chamado. Conte o que aconteceu sem o número."
const CONTATO_OBRIGATORIO = "Deixe um e-mail ou um telefone com DDD para respondermos."
const CONTATO_INVALIDO = "Escreva um e-mail ou um telefone com DDD."
const CONTATO_NAO_PERMITIDO =
  "Com a sua sessão, a resposta chega nos seus avisos. Não é preciso contato."
const PADRAO = "Não foi possível enviar a sua mensagem. Tente de novo."
export const SEM_CONEXAO_AJUDA =
  "Você está sem internet. Sua mensagem fica aqui; envie quando a internet voltar."

/**
 * Cada recusa da Ajuda tem frase própria. O servidor manda a sua quando
 * existe; o erro de rede mantém o texto na tela sem prometer fila.
 */
export function mensagemDeFalhaDeAjuda(falha: unknown): string {
  if (!(falha instanceof FalhaDaApi)) return PADRAO
  const motivo = falha.motivoDoServidor
  if (falha.codigo === "rede") return SEM_CONEXAO_AJUDA
  if (motivo === "cpf-no-texto") return falha.mensagem ?? CPF_NO_TEXTO
  if (motivo === "contato-obrigatorio") return falha.mensagem ?? CONTATO_OBRIGATORIO
  if (motivo === "contato-invalido") return falha.mensagem ?? CONTATO_INVALIDO
  if (motivo === "contato-nao-permitido") return falha.mensagem ?? CONTATO_NAO_PERMITIDO
  if (falha.codigo === "sem-sessao" || motivo === "sem-sessao") return SEM_SESSAO
  if (falha.codigo === "limite" || motivo === "limite") return LIMITE
  if (motivo === "grande-demais") return "A mensagem ficou grande demais. Encurte um pouco."
  if (falha.codigo === "indisponivel") return INDISPONIVEL
  if (falha.codigo === "invalido") {
    return falha.mensagem ?? "Confira o que você escreveu e tente de novo."
  }
  return PADRAO
}
