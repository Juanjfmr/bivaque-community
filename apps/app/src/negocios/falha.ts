import { FalhaDaApi } from "@/lib/api/cliente"

/** O que a pessoa lê quando algo de Negócios falha; o mesmo molde das outras telas. */
export type AcaoQueFalha =
  | "lista"
  | "ficha"
  | "salvar"
  | "correcao"
  | "relato"
  | "reivindicacao"
  | "indicacao"
  | "denuncia"
  | "sugestao"
  | "sugestoes"

const PADRAO: Readonly<Record<AcaoQueFalha, string>> = {
  lista: "Não foi possível carregar os negócios. Tente de novo.",
  ficha: "Não foi possível abrir o negócio. Tente de novo.",
  salvar: "Não foi possível salvar. Tente de novo.",
  correcao: "Não foi possível enviar a correção. Tente de novo.",
  relato: "Não foi possível enviar o relato. Tente de novo.",
  reivindicacao: "Não foi possível enviar o pedido. Tente de novo.",
  indicacao: "Não foi possível atualizar a indicação. Tente de novo.",
  denuncia: "Não foi possível enviar a denúncia. Tente de novo.",
  sugestao: "Não foi possível concluir a sugestão. Seus dados continuam aqui; tente de novo.",
  sugestoes: "Não foi possível carregar suas sugestões. Tente de novo.",
}

function motivoDaFalha(falha: FalhaDaApi, acao: AcaoQueFalha): string | null {
  if (falha.codigo === "conflito") {
    if (falha.motivoDoServidor === "indicacao-removida")
      return "Sua indicação foi retirada e não está mais ativa. Você pode indicar de novo."
    if (falha.motivoDoServidor === "nota-ocultada")
      return "A nota desta indicação foi ocultada pela moderação. Você pode indicar de novo sem texto."
    if (falha.motivoDoServidor === "familia-ja-indicou")
      return "Sua família já indicou este negócio."
    if (falha.motivoDoServidor === "ja-denunciada") return "Você já denunciou esta nota."
  }
  if (falha.codigo === "recusado") {
    if (falha.motivoDoServidor === "nivel-dois-necessario")
      return acao === "reivindicacao"
        ? "Assumir um negócio pede a verificação de documento. Confirme seu e-mail funcional ou envie um documento."
        : "Para enviar a foto, sua conta precisa da verificação de documento. Você pode enviar sem foto."
    if (acao === "indicacao") return "Sua conta não pode indicar este negócio."
    if (acao === "denuncia") return "Sua conta não pode denunciar esta nota."
    if (acao === "sugestao") return "Sua conta não pode enviar sugestões de negócio agora."
  }
  if (falha.codigo === "indisponivel" && falha.status === 503)
    return "O serviço está indisponível agora. Tente de novo em instantes."
  if (falha.codigo === "invalido") {
    if (falha.motivoDoServidor === "foto-invalida")
      return "A foto não pôde ser usada. Escolha outra imagem."
    if (acao === "denuncia") return "Escreva o motivo da denúncia."
    if (acao === "indicacao") return "A nota pode ter até 280 caracteres."
    if (acao === "sugestao")
      return falha.mensagem ?? "Confira os dados da sugestão: nome, categoria, bairro e telefone."
  }
  if (falha.codigo === "nao-encontrado") {
    if (acao === "indicacao" || acao === "denuncia")
      return "Este negócio ou esta indicação não está mais disponível."
    if (acao === "sugestao") return "Não foi possível confirmar sua cidade atual. Tente de novo."
  }
  return null
}

export function mensagemDaFalha(falha: unknown, acao: AcaoQueFalha): string {
  if (!(falha instanceof FalhaDaApi)) return PADRAO[acao]
  if (falha.codigo === "sem-sessao") return "Sua sessão expirou. Entre de novo para continuar."
  if (falha.codigo === "limite")
    return acao === "sugestao"
      ? "Sua família já enviou sugestões demais hoje. Tente de novo amanhã."
      : "Muitas tentativas seguidas. Espere um pouco."
  if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
  if (falha.motivoDoServidor === "sem-cidade") {
    return "Escolha a sua cidade para ver os negócios de lá."
  }
  const motivo = motivoDaFalha(falha, acao)
  if (motivo !== null) return motivo
  if (falha.mensagem !== null) return falha.mensagem
  if (falha.codigo === "nao-encontrado") return "Este negócio não está mais disponível."
  return PADRAO[acao]
}

/** O estado visual de uma leitura que falhou: 404, 403, sem rede ou erro comum. */
export type EstadoDaFalha = "indisponivel" | "sem-permissao" | "sem-conexao" | "erro"

export function estadoDaFalha(falha: unknown): EstadoDaFalha {
  if (!(falha instanceof FalhaDaApi)) return "erro"
  if (falha.codigo === "nao-encontrado") return "indisponivel"
  if (falha.codigo === "recusado" || falha.codigo === "sem-sessao") return "sem-permissao"
  if (falha.codigo === "rede") return "sem-conexao"
  return "erro"
}

/** 503 é o servidor fora do ar por um tempo; a tela diz isso sem prometer retentativa sozinha. */
export function servicoIndisponivel(falha: unknown): boolean {
  return falha instanceof FalhaDaApi && falha.status === 503
}

/** Texto da leitura que falhou, sem prometer envio automático quando a rede cai. */
export function descricaoDaFalha(falha: unknown): string {
  if (servicoIndisponivel(falha))
    return "O serviço está indisponível agora. Tente de novo em instantes."
  if (estadoDaFalha(falha) === "sem-conexao") return "Confira a internet e tente de novo."
  return "Algo falhou. Confira a conexão e tente de novo."
}
