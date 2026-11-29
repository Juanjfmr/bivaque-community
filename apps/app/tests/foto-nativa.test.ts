import { Camera } from "@capacitor/camera"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FalhaDaApi } from "../lib/api/cliente"
import { enviarAvatar, lerAvatar, removerAvatar } from "../lib/dados/voce"
import { fotoDaCamera } from "../lib/nativo/foto"

vi.mock("@capacitor/camera", () => ({
  Camera: { getPhoto: vi.fn() },
  CameraResultType: { Uri: "uri" },
  CameraSource: { Prompt: "PROMPT" },
}))

describe("foto nativa", () => {
  it("transforma a foto em arquivo para o envio existente", async () => {
    vi.mocked(Camera.getPhoto).mockResolvedValue({
      webPath: "https://localhost/foto",
      format: "jpeg",
      saved: false,
    })
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(new Blob(["foto"], { type: "image/jpeg" }))),
    )
    const foto = await fotoDaCamera()
    expect(foto.type).toBe("image/jpeg")
    expect(await foto.text()).toBe("foto")
    vi.unstubAllGlobals()
  })
  it("recusa foto sem caminho", async () => {
    vi.mocked(Camera.getPhoto).mockResolvedValue({ format: "jpeg", saved: false })
    await expect(fotoDaCamera()).rejects.toThrow()
  })
})

function responder(corpo: unknown, status = 200) {
  const buscar = vi.fn(
    async (_entrada: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify(corpo), {
        status,
        headers: { "content-type": "application/json" },
      }),
  )
  vi.stubGlobal("fetch", buscar)
  return buscar
}

afterEach(() => vi.unstubAllGlobals())

describe("foto própria da sessão", () => {
  it("lê temFoto e a URL assinada do GET", async () => {
    const buscar = responder({ temFoto: true, url: "https://assinada.invalid/foto" })
    await expect(lerAvatar()).resolves.toEqual({
      temFoto: true,
      url: "https://assinada.invalid/foto",
    })
    expect(buscar.mock.calls[0]?.[0]).toBe("/api/app/voce/avatar")
  })

  it("sem foto a URL é nula", async () => {
    responder({ temFoto: false, url: null })
    await expect(lerAvatar()).resolves.toEqual({ temFoto: false, url: null })
  })

  it("envia multipart no campo avatar", async () => {
    const buscar = responder({ ok: true })
    const arquivo = new File(["foto"], "eu.webp", { type: "image/webp" })
    await expect(enviarAvatar(arquivo)).resolves.toEqual({ ok: true })
    const init = (buscar.mock.calls[0]?.[1] ?? {}) as RequestInit
    expect(init.method).toBe("POST")
    expect(init.body).toBeInstanceOf(FormData)
    expect((init.body as FormData).get("avatar")).toBe(arquivo)
  })

  it("remove pelo DELETE da própria sessão", async () => {
    const buscar = responder({ ok: true })
    await expect(removerAvatar()).resolves.toEqual({ ok: true })
    expect(((buscar.mock.calls[0]?.[1] ?? {}) as RequestInit).method).toBe("DELETE")
  })

  it("503 sobe como falha, não como foto gravada", async () => {
    responder({ erro: "indisponivel" }, 503)
    await expect(lerAvatar()).rejects.toBeInstanceOf(FalhaDaApi)
  })
})
