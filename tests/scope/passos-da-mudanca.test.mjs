import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { PASSOS_DA_MUDANCA } from "../../packages/contracts/src/mudanca.ts"

const MIGRATIONS = join(import.meta.dirname, "..", "..", "supabase", "migrations")

test("o banco lembra os mesmos passos e dias que o app mostra", () => {
  const corpo = readdirSync(MIGRATIONS)
    .sort()
    .map((arquivo) => readFileSync(join(MIGRATIONS, arquivo), "utf8"))
    .map((sql) =>
      /function private\.moving_reminder_steps\(\)[\s\S]*?as \$\$([\s\S]*?)\$\$/.exec(sql),
    )
    .filter((achado) => achado !== null)
    .at(-1)?.[1]
  assert.ok(corpo, "private.moving_reminder_steps não achada")
  const doBanco = [...corpo.matchAll(/\('([a-z0-9-]+)', (-?\d+)\)/g)].map(([, id, dias]) => [
    id,
    Number(dias),
  ])
  assert.deepEqual(
    doBanco,
    PASSOS_DA_MUDANCA.map(({ id, dias }) => [id, dias]),
  )
})
