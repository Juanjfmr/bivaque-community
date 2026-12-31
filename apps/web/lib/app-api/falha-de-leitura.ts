import { log } from "../logger"

/**
 * Deixa no registro do servidor por que uma leitura virou 503. Só o código e a mensagem do
 * erro, sem a linha lida nem quem pediu: a resposta ao app continua sem detalhe.
 */
export function registrarFalhaDeLeitura(rota: string, erro: unknown): void {
  const corpo = typeof erro === "object" && erro !== null ? (erro as Record<string, unknown>) : {}
  log.error("app-api: leitura indisponível", {
    rota,
    codigo: typeof corpo["code"] === "string" ? corpo["code"] : null,
    detalhe: typeof corpo["message"] === "string" ? corpo["message"].slice(0, 200) : null,
  })
}
