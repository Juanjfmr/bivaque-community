import { FalhaDaApi } from "@/lib/api/cliente"

/** Cada ação do Guia tem a própria frase quando o servidor não manda uma. */
export type AcaoQueFalha =
  | "lista"
  | "verbete"
  | "salvar"
  | "atualizar"
  | "lugar"
  | "correcoes"
  | "salvos"

const PADRAO: Readonly<Record<AcaoQueFalha, string>> = {
  lista: "Não foi possível carregar o Guia. Tente de novo.",
  verbete: "Não foi possível abrir esta referência. Tente de novo.",
  salvar: "Não foi possível salvar. Tente de novo.",
  atualizar: "Não foi possível enviar a sugestão. Seu texto continua aqui; tente de novo.",
  lugar: "Não foi possível enviar a sugestão. Seus dados continuam aqui; tente de novo.",
  correcoes: "Não foi possível carregar suas sugestões. Tente de novo.",
  salvos: "Não foi possível carregar o que você salvou do Guia. Tente de novo.",
}

/**
 * A fala da falha do Guia: sessão, limite e rede primeiro; o texto que o
 * servidor preparou (limite de sugestões, falta de artigo, dados inválidos)
 * quando veio; depois a frase da ação.
 */
export function mensagemDaFalha(falha: unknown, acao: AcaoQueFalha): string {
  if (!(falha instanceof FalhaDaApi)) return PADRAO[acao]
  if (falha.codigo === "sem-sessao") return "Sua sessão expirou. Entre de novo para continuar."
  if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
  if (falha.codigo === "limite") {
    return falha.mensagem ?? "Muitas tentativas seguidas. Espere um pouco e tente de novo."
  }
  if (falha.codigo === "recusado") {
    if (falha.motivoDoServidor === "sem-cidade") {
      return "Escolha a sua cidade para ver o Guia de lá."
    }
    if (falha.mensagem !== null) return falha.mensagem
    if (acao === "salvar") return "Esta referência não pode ser salva pela sua conta."
    return "Sua conta não pode fazer isso agora."
  }
  if (falha.codigo === "invalido") {
    if (falha.motivoDoServidor === "sem-artigo") {
      return "Esta referência ainda não tem ficha publicada para atualizar."
    }
    if (falha.mensagem !== null) return falha.mensagem
    return PADRAO[acao]
  }
  if (falha.codigo === "nao-encontrado") {
    if (acao === "verbete" || acao === "salvar" || acao === "atualizar") {
      return "Esta referência não está mais disponível."
    }
    return "Não encontramos o que você procurava."
  }
  if (falha.codigo === "indisponivel") {
    if (falha.status === 503) {
      return "O serviço está indisponível agora. Tente de novo em instantes."
    }
    return PADRAO[acao]
  }
  if (falha.mensagem !== null) return falha.mensagem
  return PADRAO[acao]
}

/** 503 é o servidor fora do ar por um tempo; a tela diz isso sem prometer retentativa sozinha. */
export function servicoIndisponivel(falha: unknown): boolean {
  return falha instanceof FalhaDaApi && falha.status === 503
}

export type EstadoDaFalha = "indisponivel" | "sem-permissao" | "sem-conexao" | "erro"

/** O estado visual de uma leitura que falhou: 404, 403/401, sem rede ou erro comum. */
export function estadoDaFalha(falha: unknown): EstadoDaFalha {
  if (!(falha instanceof FalhaDaApi)) return "erro"
  if (falha.codigo === "nao-encontrado") return "indisponivel"
  if (falha.codigo === "recusado" || falha.codigo === "sem-sessao") return "sem-permissao"
  if (falha.codigo === "rede") return "sem-conexao"
  return "erro"
}

/** Frase curta da leitura que falhou, sem prometer envio automático. */
export function descricaoDaFalha(falha: unknown): string {
  if (falha instanceof FalhaDaApi && falha.status === 503) {
    return "O serviço está indisponível agora. Tente de novo em instantes."
  }
  if (estadoDaFalha(falha) === "sem-conexao") return "Confira a internet e tente de novo."
  return "Algo falhou. Confira a conexão e tente de novo."
}
