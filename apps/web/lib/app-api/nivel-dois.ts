import { responder } from "./rota-do-app"

export function ehNivelDoisNecessario(erro: unknown): boolean {
  if (typeof erro !== "object" || erro === null) return false
  const valor = erro as { code?: unknown; message?: unknown }
  return (
    valor.code === "42501" &&
    typeof valor.message === "string" &&
    valor.message.includes("level_two_required")
  )
}

export function respostaNivelDois(request: Request) {
  return responder(
    request,
    {
      erro: "nivel-dois-necessario",
      motivo: "Confirme com seu e-mail funcional ou um documento para usar esta parte.",
      caminhos: ["email-funcional", "documento"],
    },
    403,
  )
}
