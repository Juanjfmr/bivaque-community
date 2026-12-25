import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { createClient } from "@supabase/supabase-js"
import type { Database } from "../../supabase/database.generated"
import { apiForSession, readEnvLocal, signInAs } from "./helpers/session"

const MEMBER_EMAIL = "membro-1@bivaque.example.invalid"
const OPERATOR_EMAIL = "operador@bivaque.example.invalid"
const CONTACT = "pedido-operador@example.invalid"

for (const colorScheme of ["light", "dark"] as const) {
  test(`fila de oposição fecha pedidos e protege o contato em ${colorScheme} @stateful`, async ({
    page,
    baseURL,
  }) => {
    const remote = process.env["SUPABASE_URL"] ?? "http://127.0.0.1:55321"
    const key =
      process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? readEnvLocal("SUPABASE_SERVICE_ROLE_KEY")
    if (
      !key ||
      !baseURL ||
      ![remote, baseURL].every((url) => ["127.0.0.1", "localhost"].includes(new URL(url).hostname))
    ) {
      throw new Error("A prova precisa de Supabase e Next locais com credenciais descartáveis.")
    }

    const admin = createClient<Database>(remote, key, { auth: { persistSession: false } })
    await signInAs(page.context(), MEMBER_EMAIL)
    const memberApi = await apiForSession(page.context())
    let memberId: string
    try {
      const response = await memberApi.get("/auth/v1/user")
      if (!response.ok()) throw new Error("A sessão do membro sintético não foi reconhecida.")
      const member = (await response.json()) as { id?: unknown }
      if (typeof member.id !== "string") throw new Error("Sessão sintética sem identificador.")
      memberId = member.id
    } finally {
      await memberApi.dispose()
    }
    const membership = await admin
      .from("locality_memberships")
      .select("locality_id")
      .eq("user_id", memberId)
      .eq("kind", "current")
      .eq("access", "active")
      .single()
    if (membership.error) throw new Error("Membro sintético sem cidade ativa.")

    const providerId = randomUUID()
    const label = `Negócio sintético ${providerId.slice(0, 8)}`
    const profile = await admin.from("provider_profiles").insert({
      id: providerId,
      display_name: label,
      category: "alimentacao",
      listing_source: "seed_whatsapp",
    })
    expect(profile.error?.code, "criação da ficha sintética").toBeUndefined()
    const reach = await admin.from("provider_reach").insert({
      provider_id: providerId,
      scope_type: "locality",
      scope_id: membership.data.locality_id,
      source: "free",
      active: true,
    })
    expect(reach.error?.code, "alcance sintético ativo").toBeUndefined()
    const submit = await admin.rpc("submit_provider_claim_or_removal", {
      p_user_id: memberId,
      p_provider_id: providerId,
      p_action: "remove",
      p_requester_contact: CONTACT,
      p_note: "Pedido sintético de oposição.",
    })
    expect(submit.error?.code, "registro do pedido").toBeUndefined()
    const request = await admin
      .from("provider_claim_or_removal_requests")
      .select("id")
      .eq("provider_id", providerId)
      .single()
    if (request.error) throw new Error("Pedido sintético não foi persistido.")

    await page.emulateMedia({ colorScheme })
    const caso = `/painel/business_request/${request.data.id}`
    await page.goto(caso)
    await expect(page.getByRole("heading", { name: label })).toHaveCount(0)
    await expect(page.getByText(CONTACT, { exact: true })).toHaveCount(0)

    await signInAs(page.context(), OPERATOR_EMAIL)
    await page.goto(caso)
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible()
    await expect(page.getByText(CONTACT, { exact: true })).toBeVisible()
    await expect(page.locator(".operator-panel")).toHaveCSS("color-scheme", colorScheme)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page
      .getByRole("checkbox", { name: "Confirmo que esta ficha comunitária deve ser removida." })
      .check()
    await page.getByRole("button", { name: "Remover ficha" }).click()
    // A decisão fica na própria tela: aviso, caso encerrado e registro; nunca "não encontrado".
    await expect(page.getByRole("status").filter({ hasText: "Ficha removida." })).toBeVisible()
    await expect(page.getByText("Caso resolvido.")).toBeVisible()
    await expect(page.getByText(CONTACT, { exact: true })).toHaveCount(0)
    await expect(
      page
        .getByRole("region", { name: "Registro das ações" })
        .getByText("Ficha comunitária removida"),
    ).toBeVisible()

    const closed = await admin
      .from("provider_claim_or_removal_requests")
      .select("status, requester_contact, note")
      .eq("id", request.data.id)
      .single()
    expect(closed.error?.code).toBeUndefined()
    expect(closed.data).toEqual({ status: "resolved", requester_contact: null, note: null })
  })
}
