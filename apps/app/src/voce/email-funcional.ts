import { FalhaDaEntrada, pedir, type Resposta, texto } from "@/src/entrada/abertura"
import { mensagemDaFalha } from "./falha"

/**
 * Confirmação de nível 2 pelo e-mail funcional. O endereço e o código vão só no
 * corpo do POST: nada daqui passa por cache, rascunho, URL ou log.
 */

const ESPERA_PADRAO = 60

export type PedidoDoCodigo =
  | Readonly<{ estado: "enviado"; reenviarEm: number }>
  | Readonly<{ estado: "limite"; reenviarEm: number; mensagem: string }>
  /** A conta já está no nível 2 (confirmada em outra tela ou aparelho). */
  | Readonly<{ estado: "ja-confirmado" }>
  | Readonly<{ estado: "recusado"; mensagem: string }>

export type ConfirmacaoDoCodigo =
  | Readonly<{ estado: "confirmado" }>
  | Readonly<{ estado: "codigo-invalido"; mensagem: string }>
  /** Falha passageira: o código digitado continua valendo e fica no campo. */
  | Readonly<{ estado: "recusado"; mensagem: string }>

const RECUSAS: Readonly<Record<string, string>> = {
  "email-invalido": "Confira o e-mail e tente de novo.",
  "conta-familiar":
    "Conta de família não se confirma por e-mail funcional. Ela vale pelo vínculo de quem convidou.",
  "nao-elegivel": "Sua conta não pode ser confirmada por e-mail agora. Confirme seu CPF primeiro.",
}

/** A espera em palavras: segundos até um minuto e meio, depois minutos e horas. */
export function textoDaEspera(segundos: number): string {
  if (segundos <= 90) return `${segundos} s`
  if (segundos <= 90 * 60) return `${Math.ceil(segundos / 60)} min`
  return `${Math.ceil(segundos / 3600)} h`
}

function falhaComum(resposta: Resposta): string {
  return mensagemDaFalha(
    new FalhaDaEntrada(texto(resposta.corpo, "erro") ?? "indisponivel", resposta.status),
    "email-funcional",
  )
}

function esperaDaResposta(resposta: Resposta): number {
  const valor = resposta.corpo["reenviarEm"]
  return typeof valor === "number" && Number.isFinite(valor) && valor > 0 ? valor : ESPERA_PADRAO
}

export async function pedirCodigoFuncional(email: string): Promise<PedidoDoCodigo> {
  let resposta: Resposta
  try {
    resposta = await pedir("work-email", { metodo: "POST", corpo: { email: email.trim() } })
  } catch (falha) {
    return { estado: "recusado", mensagem: mensagemDaFalha(falha, "email-funcional") }
  }
  const erro = texto(resposta.corpo, "erro")
  if (resposta.status === 200 && resposta.corpo["enviado"] === true) {
    return { estado: "enviado", reenviarEm: esperaDaResposta(resposta) }
  }
  if (resposta.status === 429) {
    const reenviarEm = esperaDaResposta(resposta)
    return {
      estado: "limite",
      reenviarEm,
      mensagem: `Muitos pedidos de código. Tente de novo em ${textoDaEspera(reenviarEm)}.`,
    }
  }
  if (erro === "ja-confirmado") return { estado: "ja-confirmado" }
  if (erro === "dominio-nao-aceito") {
    return {
      estado: "recusado",
      mensagem:
        texto(resposta.corpo, "motivo") ??
        "Use um e-mail da Força, terminado em fab.mil.br, eb.mil.br ou marinha.mil.br.",
    }
  }
  return {
    estado: "recusado",
    mensagem: (erro === null ? undefined : RECUSAS[erro]) ?? falhaComum(resposta),
  }
}

export async function confirmarCodigoFuncional(codigo: string): Promise<ConfirmacaoDoCodigo> {
  let resposta: Resposta
  try {
    resposta = await pedir("work-email/confirm", { metodo: "POST", corpo: { codigo } })
  } catch (falha) {
    return { estado: "recusado", mensagem: mensagemDaFalha(falha, "email-funcional") }
  }
  if (resposta.status === 200 && resposta.corpo["confirmado"] === true) {
    return { estado: "confirmado" }
  }
  if (resposta.status === 400 && resposta.corpo["erro"] === "codigo-invalido") {
    return {
      estado: "codigo-invalido",
      mensagem: texto(resposta.corpo, "motivo") ?? "Código inválido ou vencido. Peça outro.",
    }
  }
  return { estado: "recusado", mensagem: falhaComum(resposta) }
}
