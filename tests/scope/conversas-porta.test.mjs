import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

const raiz = join(import.meta.dirname, "../..")
const ler = (caminho) => readFileSync(join(raiz, caminho), "utf8")

test("rotas de conversas usam sessão e não usam privilégio de serviço", () => {
  for (const rota of ["route.ts", "[id]/route.ts", "[id]/mensagens/route.ts"]) {
    const fonte = ler(`apps/web/app/api/app/conversas/${rota}`)
    assert.match(fonte, /exigirSessao/)
    assert.match(fonte, /opcoesDoApp/)
    assert.doesNotMatch(fonte, /clienteDeServicoOuNulo|service_role/)
  }
  assert.match(ler("apps/web/app/api/app/conversas/[id]/mensagens/route.ts"), /conferirEscrita/)
  assert.doesNotMatch(
    ler("apps/web/app/api/app/conversas/_assunto.ts"),
    /clienteDeServicoOuNulo|service_role/,
  )
})
