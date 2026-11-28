import { expect, type Page, test } from "@playwright/test"
import {
  criarContaConfirmada,
  criarConvitePendente,
  enderecoSintetico,
  MEMBRO_SEMEADO,
  semearSessaoDeMembro,
} from "./entrada-real-ajuda"

// COMECE-002 — prova SEM interceptação das rotas alteradas do cartão.
//
// Diferente de `comece-cartao-real.spec.ts` (interface com fontes simuladas),
// aqui as chamadas vão ao Next de verdade e ao banco descartável exclusivo.
// Toda identidade e imagem são sintéticas: o membro semeado `visual@…invalid`
// e o titular `membro-1@…invalid` do seed local, e imagens 2x2 geradas só para
// este teste. Nenhum dado pessoal real entra na prova.

const PNG = [
  "iVBORw0KGgoAAAANSUhEUgAAAAIA",
  "AAACCAYAAABytg0kAAAACXBIWXMA",
  "AAPoAAAD6AG1e1JrAAAAEUlEQVQI",
  "mWM4kWL0H4QZYAwAVEAJdbiFg6cA",
  "AAAASUVORK5CYII=",
].join("")
const JPG = [
  "/9j/2wBDAAYEBQYFBAYGBQYHBwYI",
  "ChAKCgkJChQODwwQFxQYGBcUFhYa",
  "HSUfGhsjHBYWICwgIyYnKSopGR8t",
  "MC0oMCUoKSj/2wBDAQcHBwoIChMK",
  "ChMoGhYaKCgoKCgoKCgoKCgoKCgo",
  "KCgoKCgoKCgoKCgoKCgoKCgoKCgo",
  "KCgoKCgoKCgoKCgoKCj/wAARCAAC",
  "AAIDASIAAhEBAxEB/8QAFQABAQAA",
  "AAAAAAAAAAAAAAAAAAP/xAAUEAEA",
  "AAAAAAAAAAAAAAAAAAAA/8QAFAEB",
  "AAAAAAAAAAAAAAAAAAAABv/EABQR",
  "AQAAAAAAAAAAAAAAAAAAAAD/2gAM",
  "AwEAAhEDEQA/AJAB58//2Q==",
].join("")

type Resposta = Readonly<{ status: number; corpo: Record<string, unknown> }>

/** Chamada à API do app com o cookie da própria sessão (sem service_role). */
async function api(
  page: Page,
  caminho: string,
  metodo: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
  corpo?: unknown,
): Promise<Resposta> {
  return page.evaluate(
    async ({ caminho, metodo, corpo }) => {
      const resposta = await fetch(caminho, {
        method: metodo,
        credentials: "include",
        headers: { "x-bivaque-app": "bivaque-spa", "content-type": "application/json" },
        ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
      })
      const texto = await resposta.text()
      const lido: unknown = texto === "" ? {} : JSON.parse(texto)
      const dados =
        lido !== null && typeof lido === "object" && !Array.isArray(lido)
          ? (lido as Record<string, unknown>)
          : {}
      return { status: resposta.status, corpo: dados }
    },
    { caminho, metodo, corpo },
  )
}

async function enviarImagem(
  page: Page,
  base64: string,
  mimeType: "image/png" | "image/jpeg",
  nome: string,
): Promise<{ status: number; texto: string }> {
  return page.evaluate(
    async ({ base64, mimeType, nome }) => {
      const bytes = Uint8Array.from(atob(base64), (caractere) => caractere.charCodeAt(0))
      const formulario = new FormData()
      formulario.append("avatar", new Blob([bytes], { type: mimeType }), nome)
      const resposta = await fetch("/api/app/voce/avatar", {
        method: "POST",
        credentials: "include",
        headers: { "x-bivaque-app": "bivaque-spa" },
        body: formulario,
      })
      return { status: resposta.status, texto: (await resposta.text()).slice(0, 200) }
    },
    { base64, mimeType, nome },
  )
}

/** Primeiros bytes da imagem assinada devolvida pelo GET, sem interceptação. */
async function bytesDaImagem(page: Page, url: string): Promise<number[]> {
  return page.evaluate(async (url) => {
    const resposta = await fetch(url, { cache: "no-store" })
    const dados = new Uint8Array(await resposta.arrayBuffer())
    return Array.from(dados.slice(0, 3))
  }, url)
}

test.describe("Comece no Bivaque — rotas reais sem interceptação", { tag: "@stateful" }, () => {
  test.beforeEach(async ({ page, context }) => {
    await semearSessaoDeMembro(context, MEMBRO_SEMEADO)
    // A origem do fetch relativo é a do app; sem esta navegação o evaluate
    // roda em about:blank e o navegador não resolve "/api/app/…".
    await page.goto("/app/inicio")
  })

  test("foto: enviar PNG, trocar por JPG, obter a imagem e remover", async ({ page }) => {
    const envio = await enviarImagem(page, PNG, "image/png", "sintetica.png")
    expect(envio.status, envio.texto).toBe(200)
    const primeiro = await api(page, "/api/app/voce/avatar")
    expect(primeiro.status).toBe(200)
    expect(primeiro.corpo["temFoto"]).toBe(true)
    const primeiraUrl = primeiro.corpo["url"]
    expect(typeof primeiraUrl).toBe("string")

    // O GET devolve uma URL assinada que realmente serve os bytes enviados.
    expect(await bytesDaImagem(page, primeiraUrl as string)).toEqual([0x89, 0x50, 0x4e])

    const troca = await enviarImagem(page, JPG, "image/jpeg", "sintetica.jpg")
    expect(troca.status, troca.texto).toBe(200)
    const segunda = await api(page, "/api/app/voce/avatar")
    expect(segunda.status).toBe(200)
    expect(segunda.corpo["temFoto"]).toBe(true)
    const segundaUrl = segunda.corpo["url"]
    expect(typeof segundaUrl).toBe("string")
    // A troca de formato não pode continuar servindo a imagem antiga.
    expect(await bytesDaImagem(page, segundaUrl as string)).toEqual([0xff, 0xd8, 0xff])

    const remocao = await api(page, "/api/app/voce/avatar", "DELETE")
    expect(remocao.status).toBe(200)
    expect(remocao.corpo["ok"]).toBe(true)
    const depois = await api(page, "/api/app/voce/avatar")
    expect(depois.status).toBe(200)
    expect(depois.corpo["temFoto"]).toBe(false)
  })

  test("família: convite pendente não vale; titular com vínculo aceito vale", async ({
    page,
    context,
  }) => {
    // Conta nova, sintética: o convite pendente não pode virar vínculo aceito.
    const email = enderecoSintetico("familia-real")
    await criarContaConfirmada(email)
    await criarConvitePendente(email)
    await semearSessaoDeMembro(context, email)
    const pendente = await api(page, "/api/app/voce/familia")
    expect(pendente.status, "GET /api/app/voce/familia com JWT da própria sessão").toBe(200)
    expect(pendente.corpo["vinculoAceito"], "convite pendente não conta").toBe(false)
    const familia = pendente.corpo["familia"]
    expect(familia !== null && typeof familia === "object").toBe(true)

    // O titular semeado (`membro-1`, id 30000000-…0001) tem link aceito no seed.
    await semearSessaoDeMembro(context, "membro-1@bivaque.example.invalid")
    const aceito = await api(page, "/api/app/voce/familia")
    expect(aceito.status).toBe(200)
    expect(aceito.corpo["vinculoAceito"], "vínculo aceito da persona semeada").toBe(true)
  })

  test("avisos: padrão sem linha gravada contra escolha gravada com tudo desligado", async ({
    page,
    context,
  }) => {
    const email = enderecoSintetico("avisos-reais")
    await criarContaConfirmada(email)
    await semearSessaoDeMembro(context, email)
    const antes = await api(page, "/api/app/avisos/preferencias")
    expect(antes.status).toBe(200)
    expect(antes.corpo["configurado"]).toBe(false)

    const tipos = ["comments", "events", "product_news", "indications", "messages"] as const
    const canais = tipos.flatMap((notificationType) =>
      (["in_app", "email", "push"] as const).map((channel) => ({
        notificationType,
        channel,
        enabled: false,
      })),
    )
    const gravacao = await api(page, "/api/app/avisos/preferencias", "PATCH", {
      comments: false,
      events: false,
      productNews: false,
      indications: false,
      messages: false,
      resumoCidade: "off",
      channels: canais,
    })
    expect(gravacao.status).toBe(200)

    const depois = await api(page, "/api/app/avisos/preferencias")
    expect(depois.status).toBe(200)
    expect(depois.corpo["configurado"], "escolha gravada com tudo desligado").toBe(true)
    const preferencias = depois.corpo["preferencias"]
    expect(preferencias !== null && typeof preferencias === "object").toBe(true)
    for (const chave of ["comments", "events", "productNews", "indications", "messages"]) {
      expect(
        (preferencias as Record<string, unknown>)[chave],
        `preferência ${chave} desligada`,
      ).toBe(false)
    }
  })
})
