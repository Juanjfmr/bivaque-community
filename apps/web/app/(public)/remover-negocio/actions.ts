"use server"

import { detectCpf, telefoneE164, telefoneE164Valido } from "@bivaque/domain"
import { headers } from "next/headers"
import {
  chaveDeLimite,
  ipConfiavel,
  limitadorConfigurado,
  normalizarIp,
} from "../../../lib/app-api/entrada-limite"
import { createServerClient } from "../../../lib/supabase/server"
import type { EstadoDoPedido } from "./form"

// Página aberta: a resposta de sucesso é a mesma exista ou não o telefone, e o
// envio não consulta o cadastro. Nome e telefone nunca entram em log.
const INDISPONIVEL = "Não foi possível enviar agora. Tente de novo em alguns minutos."
const RECEBIDO: EstadoDoPedido = { enviado: true, mensagem: "" }

function falha(mensagem: string): EstadoDoPedido {
  return { enviado: false, mensagem }
}

function texto(form: FormData, campo: string): string {
  const valor = form.get(campo)
  return typeof valor === "string" ? valor.trim() : ""
}

export async function pedirRemocao(
  _anterior: EstadoDoPedido,
  form: FormData,
): Promise<EstadoDoPedido> {
  // Campo escondido que só um robô preenche.
  if (texto(form, "site") !== "") return RECEBIDO

  const negocio = texto(form, "negocio")
  const informado = texto(form, "telefone")
  const telefone = telefoneE164Valido(informado) ? telefoneE164(informado) : null
  const mensagem = texto(form, "mensagem")
  if (negocio.length < 2 || negocio.length > 120) return falha("Escreva o nome do negócio.")
  if (telefone === null) {
    return falha("Escreva o telefone com o DDD.")
  }
  if (mensagem.length > 500) return falha("A observação tem no máximo 500 caracteres.")
  if (detectCpf(negocio) || detectCpf(mensagem)) return falha("Não escreva CPF aqui.")
  if (!limitadorConfigurado()) return falha(INDISPONIVEL)

  try {
    const servico = createServerClient()
    const ip = ipConfiavel(await headers()) ?? "sem-ip"
    // Reaproveita o limitador do chamado sem conta, com chaves próprias.
    const { data: liberado, error } = await servico.rpc("support_guest_attempt", {
      p_ip_hash: chaveDeLimite("ip", `remocao:${normalizarIp(ip)}`),
      p_contact_hash: chaveDeLimite("email", `remocao:${telefone}`),
      p_ip_max: 3,
      p_contact_max: 3,
      p_window_seconds: 3600,
      p_global_hash: chaveDeLimite("global", "remocao-de-negocio"),
      p_global_max: 60,
      p_global_window_seconds: 3600,
    })
    if (error || typeof liberado !== "boolean") return falha(INDISPONIVEL)
    if (!liberado) return falha("Muitas tentativas. Tente de novo mais tarde.")

    const envio = await servico.rpc("submit_guest_business_removal", {
      p_business_name: negocio,
      p_phone: telefone,
      // A função aceita observação nula; o tipo gerado não sabe disso.
      p_note: mensagem === "" ? (null as unknown as string) : mensagem,
    })
    if (envio.error) return falha(INDISPONIVEL)
    return RECEBIDO
  } catch {
    return falha(INDISPONIVEL)
  }
}
