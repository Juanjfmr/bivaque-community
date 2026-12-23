import { expect, test } from "@playwright/test"
import {
  criarPersona,
  criarPersonaEmOutroContexto,
  lerCorpoDaApi,
  publicarPergunta,
  registrarDiagnosticoDeFalha,
  textoUnico,
} from "./apoio"

registrarDiagnosticoDeFalha()

type DenunciaDaLista = Readonly<{
  id: string
  targetType: string
  targetHref: string | null
  reason: string
  status: string
}>

test("denunciar uma pergunta de outra conta registra a denúncia", async ({
  page,
  browser,
  baseURL,
}) => {
  await criarPersona(page, baseURL, { prefixo: "denuncia-a" })
  const titulo = textoUnico("Alguém indica um encanador?")
  const perguntaId = await publicarPergunta(page, titulo)

  const denunciante = await criarPersonaEmOutroContexto(browser, page, baseURL, {
    prefixo: "denuncia-b",
  })
  try {
    const nota = textoUnico("Parece divulgação repetida")
    await denunciante.page.goto(`/app/pergunta/${perguntaId}`)
    await expect(denunciante.page.getByRole("heading", { name: titulo })).toBeVisible()
    await denunciante.page.getByRole("button", { name: "Opções da pergunta" }).click()
    await denunciante.page.getByRole("menuitem", { name: "Denunciar pergunta" }).click()
    await denunciante.page.getByText("Spam", { exact: true }).click()
    await denunciante.page.getByPlaceholder("Evite dados pessoais.").fill(nota)
    await denunciante.page.getByRole("button", { name: "Enviar aviso" }).click()

    await expect(denunciante.page.getByText("Aviso enviado para a moderação.")).toBeVisible()
    await expect(
      denunciante.page.getByRole("button", { name: /Você enviou um aviso/ }),
    ).toBeVisible()

    const lista = (await lerCorpoDaApi(denunciante.page, "/api/app/denuncias")) as {
      denuncias: readonly DenunciaDaLista[]
    }
    const registro = lista.denuncias.find(
      (item) => item.targetHref === `/app/pergunta/${perguntaId}`,
    )
    expect(registro, "a denúncia precisa existir na lista do denunciante").toBeDefined()
    expect(registro?.targetType).toBe("recommendation_request")
    expect(registro?.reason).toContain("Spam")
    expect(registro?.reason).toContain(nota)
    expect(registro?.status).toBe("open")
    if (registro === undefined) return

    const detalhe = (await lerCorpoDaApi(
      denunciante.page,
      `/api/app/denuncias/${registro.id}`,
    )) as { denuncia: { motivo: { label: string; explanation: string | null } } }
    expect(detalhe.denuncia.motivo).toEqual({ label: "Spam", explanation: nota })
  } finally {
    await denunciante.context.close()
  }
})
