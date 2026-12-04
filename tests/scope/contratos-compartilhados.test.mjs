import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

const raiz = join(import.meta.dirname, "../..")
const ler = (caminho) => readFileSync(join(raiz, caminho), "utf8")

test("Next e SPA consomem o mesmo contrato dos endereços antigos de entrada", () => {
  assert.match(ler("apps/web/next.config.ts"), /from "@bivaque\/contracts\/entrada"/)
  assert.match(ler("apps/app/lib/navegacao/rotas.ts"), /from "@bivaque\/contracts\/entrada"/)
  assert.doesNotMatch(ler("apps/web/next.config.ts"), /const ENTRADA_ESTADOS_RETIADOS/)
})

test("a leitura de cidade da sessão não pertence a Eventos ou Mercado", () => {
  for (const modulo of ["eventos", "mercado"]) {
    const origem = ler(`apps/web/app/api/app/${modulo}/_comum.ts`)
    assert.doesNotMatch(origem, /function cidadeDaSessao/)
  }
  assert.match(ler("apps/web/lib/locality/cidade-da-sessao.ts"), /\.eq\("kind", "current"\)/)
})
