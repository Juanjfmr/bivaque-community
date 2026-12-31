import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { requisitar } from "@/lib/api/cliente"

const responder = (...status: number[]) => {
  const fetch = vi.fn(async () => new Response("{}", { status: status.shift() ?? 200 }))
  vi.stubGlobal("fetch", fetch)
  return fetch
}

describe("leitura que volta 503", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const pedir = async (init?: RequestInit) => {
    const resposta = requisitar("/api/app/voce", init)
    await vi.runAllTimersAsync()
    return (await resposta).status
  }

  it("é pedida de novo uma vez só", async () => {
    const passa = responder(503, 200)
    expect(await pedir()).toBe(200)
    expect(passa).toHaveBeenCalledTimes(2)
    const falha = responder(503, 503, 200)
    expect(await pedir()).toBe(503)
    expect(falha).toHaveBeenCalledTimes(2)
  })

  it("escrita e outros erros não se repetem (negativo)", async () => {
    const escrita = responder(503, 200)
    expect(await pedir({ method: "POST" })).toBe(503)
    expect(escrita).toHaveBeenCalledTimes(1)
    const recusa = responder(403, 200)
    expect(await pedir()).toBe(403)
    expect(recusa).toHaveBeenCalledTimes(1)
  })
})
