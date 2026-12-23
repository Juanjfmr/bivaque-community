import type { EnvioDoCodigo, ResultadoDoCpf, VerificacaoDoCodigo } from "./servidor"
import { FalhaDaEntrada } from "./servidor"

export function mensagemDoCodigo(resultado: EnvioDoCodigo | VerificacaoDoCodigo): string {
  switch (resultado.estado) {
    case "email-invalido":
      return "Confira seu e-mail e tente de novo."
    case "codigo-invalido":
      return "O código está incorreto ou venceu. Confira os números ou peça outro."
    case "limite":
      return "Muitas tentativas. Espere um pouco antes de tentar de novo."
    case "indisponivel":
      return "Não foi possível continuar por e-mail. Tente de novo."
    default:
      return ""
  }
}

export function mensagemDaFalha(erro: unknown, padrao: string): string {
  if (!(erro instanceof FalhaDaEntrada)) return padrao
  if (erro.status === 0) return "Sem conexão. Volte à internet e tente de novo."
  if (erro.status === 401) return "Sua sessão terminou. Entre de novo para continuar."
  if (erro.codigo === "aceite-pendente" || erro.codigo === "consentimento-pendente") {
    return "Aceite os documentos para continuar."
  }
  if (erro.codigo === "verificacao-pendente") return "Confirme seu vínculo para continuar."
  if (erro.status === 403) return "Sua conta não tem permissão para continuar por aqui."
  return padrao
}

export function mensagemDoCpf(resultado: ResultadoDoCpf): string {
  if (resultado.status === "verified") return ""
  if (resultado.status === "rejected") {
    return "Não encontramos seu vínculo pelo CPF. Você pode enviar um documento para conferirmos."
  }
  return "Não conseguimos confirmar seu vínculo pelo Portal agora. Tente de novo ou envie um documento."
}

const CAMPOS_DO_PROVISIONAMENTO: Readonly<Record<string, string>> = {
  "cidade-desconhecida": "Escolha outra cidade do catálogo.",
  "destino-desconhecido": "Escolha outro destino do catálogo.",
  "locality is required": "Escolha a cidade.",
  "locality is unknown": "Escolha outra cidade do catálogo.",
  "display_name is required": "Digite seu nome ou apelido.",
  "display_name is too long": "Use um nome ou apelido mais curto.",
  "moment is required": "Escolha seu momento na cidade.",
  "date is invalid": "Confira a data escolhida.",
  "date is in the past": "Escolha uma data de hoje em diante.",
  "arrival_date is required": "Escolha a data da chegada.",
  "departure_date is required": "Escolha a data da saída.",
  "destination is required": "Escolha a cidade de destino.",
  "arrival_date is not allowed": "Confira o momento e a data de chegada.",
  "departure_date is not allowed": "Confira o momento e a data de saída.",
  "destination is not allowed": "Confira o momento e a cidade de destino.",
  "destination must differ from the current city": "Escolha um destino diferente da cidade atual.",
}

export function mensagemDoProvisionamento(erro: unknown): string {
  return mensagemDaFalha(
    erro,
    (erro instanceof FalhaDaEntrada && CAMPOS_DO_PROVISIONAMENTO[erro.codigo]) ||
      "Não foi possível concluir sua entrada agora. Tente de novo.",
  )
}
