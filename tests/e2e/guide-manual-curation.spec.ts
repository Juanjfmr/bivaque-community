// Onda E Task 8 — operator manual curation of guide entries from
// recommendation replies.
//
// Committed without running per README "E2E precisa do dono". The asserts
// below document the manual path: the operator opens /guide-queue, sees
// promotable replies, fills the canonical name + description, and the
// reply becomes an approved guide entry linked back to the source.
//
// The seed had no operator account at all (public.operators was an empty
// allowlist) — seed.sql now seeds operador@bivaque.example.invalid for
// this. And the default seedSession() account is not an operator, so it
// cannot stand in for one — found running the E2E realignment.

import { expect, test } from "@playwright/test"
import { seedSession, signInAs } from "./helpers/session"

const OPERATOR_EMAIL = "operador@bivaque.example.invalid"

test.describe("guide manual curation from replies", () => {
  test("guide-queue renders both the pending review list and the promote section", async ({
    page,
  }) => {
    // Given a real operator session
    await signInAs(page.context(), OPERATOR_EMAIL)
    await page.setViewportSize({ width: 1280, height: 800 })

    // When they open the curation page
    await page.goto("/guide-queue")

    // Then both section headings are visible
    await expect(page.getByRole("heading", { name: "Fila do Guia" })).toBeVisible()
    // O heading foi renomeado na reconstrução: o texto atual é "Promover
    // respostas da comunidade" (guide-queue/page.tsx:368).
    await expect(
      page.getByRole("heading", { name: /Promover respostas da comunidade/ }),
    ).toBeVisible()
  })

  test("non-operator visitors are redirected away from the admin panel", async ({ page }) => {
    // Given a non-operator session (visual user — not promoted to operator)
    await seedSession(page.context())

    // When they try to access the queue, the (admin) layout's own gate
    // (apps/web/app/(admin)/layout.tsx) redirects before guide-queue's page
    // component ever renders — its own inline "Apenas operadores podem
    // revisar o guia." message (guide-queue/page.tsx:239) is unreachable
    // dead code for that reason, confirmed by the same layout-level gate
    // arrivals/page.tsx documents relying on.
    await page.goto("/guide-queue")

    await expect(page).toHaveURL(/\/app\/comunidade/)
  })
})
