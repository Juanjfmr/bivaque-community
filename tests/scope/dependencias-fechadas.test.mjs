import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

// TRAVA 1 — dependências fechadas.
//
// Regra em texto não segurou da última vez; esta trava faz o CI reprovar.
// Interface nova só pelo Design System Bivaque (Base UI + Material Symbols).
// Qualquer pacote novo precisa ser acrescentado AQUI, por workspace, com o
// motivo — e as bibliotecas de interface/ícones da lista proibida nunca entram,
// nem com a lista alterada.

const root = join(import.meta.dirname, "..", "..")

const WORKSPACES = [
  ".",
  "apps/app",
  "apps/web",
  "packages/contracts",
  "packages/domain",
  "packages/tokens",
]

// Lista fechada: exatamente o que existe hoje, por workspace.
const DESIGN_SYSTEM = [
  "@base-ui/react", // Design System Bivaque (pré-aprovado)
  // ícones do Design System Bivaque (pré-aprovado); o 700 deste pacote tem o traço do protótipo (500 no tamanho 24)
  "@material-symbols/svg-700",
]

const LISTA_FECHADA = {
  ".": [
    "@axe-core/playwright",
    "@biomejs/biome",
    "@bivaque/contracts",
    "@bivaque/domain",
    "@playwright/test",
    "@types/node",
    "supabase",
    "typescript",
    "vitest",
  ],
  "apps/app": [
    ...DESIGN_SYSTEM,
    "@aparajita/capacitor-secure-storage",
    "@bivaque/contracts",
    "@bivaque/tokens", // tokens do Design System Bivaque (cor, fonte, raio, movimento)
    "@capacitor/android",
    "@capacitor/app",
    "@capacitor/browser",
    "@capacitor/camera",
    "@capacitor/core",
    "@capacitor/ios",
    "@tanstack/react-query",
    "@tanstack/react-router",
    // Design System em React (apps/app/src/ds):
    "motion", // gestos e saída de elementos, só LazyMotion + m
    "class-variance-authority", // variantes tipadas dos componentes
    "tailwindcss", // utilitários lendo os tokens via @theme
    "@tailwindcss/vite", // plugin de build do Tailwind no Vite
    "react",
    "react-dom",
    "@capacitor/cli",
    "@types/react",
    "@types/react-dom",
    "@vitejs/plugin-react",
    "vite",
  ],
  "apps/web": [
    ...DESIGN_SYSTEM,
    "@bivaque/contracts",
    "@bivaque/domain",
    "@bivaque/tokens", // página inicial pública usa os tokens do Design System
    "@heroui/react", // legado congelado do painel do operador
    "@heroui/styles", // legado congelado do painel do operador
    "@sentry/nextjs",
    "@supabase/ssr",
    "@supabase/supabase-js",
    "@upstash/redis",
    "lucide-react", // legado congelado do painel do operador
    "next",
    "react",
    "react-dom",
    "sharp",
    "web-push",
    "@tailwindcss/postcss",
    "@types/react",
    "@types/react-dom",
    "@types/web-push",
    "postcss",
    "tailwindcss",
  ],
  "packages/contracts": ["@bivaque/domain", "zod"],
  "packages/domain": [],
  "packages/tokens": [],
}

// Bibliotecas de interface e ícones: proibidas mesmo que entrem na lista fechada.
const PROIBIDAS = [
  /^radix-ui$/,
  /^@radix-ui\//,
  /^@mui\//,
  /^@chakra-ui\//,
  /^antd$/,
  /^@mantine\//,
  /^@material\//,
  /^@headlessui\//,
  /^@ark-ui\//,
  /^react-aria-components$/,
  /^primereact$/,
  /^react-bootstrap$/,
  /^daisyui$/,
  /^flowbite/,
  /^@nextui-org\//,
  /^@heroui\//,
  /^lucide-react$/,
  /^react-icons$/,
  /^@heroicons\//,
  /^@tabler\/icons/,
  /^@fortawesome\//,
  /^cmdk$/,
  /^vaul$/,
  /^sonner$/,
]

// Única exceção: o legado congelado do painel do operador (só em apps/web).
// Quando a catraca (catraca-do-legado.test.mjs) chegar a zero, estas saem.
const LEGADO_CONGELADO = {
  "apps/web": ["@heroui/react", "@heroui/styles", "lucide-react"],
}

const SECOES = ["dependencies", "devDependencies", "peerDependencies"]

/** @param {{workspace: string, manifesto: object}[]} manifestos */
function analisarDependencias(manifestos, lista = LISTA_FECHADA) {
  const erros = []
  for (const { workspace, manifesto } of manifestos) {
    const permitidas = new Set(lista[workspace] ?? [])
    const congeladas = new Set(LEGADO_CONGELADO[workspace] ?? [])
    for (const secao of SECOES) {
      for (const pacote of Object.keys(manifesto[secao] ?? {})) {
        if (PROIBIDAS.some((padrao) => padrao.test(pacote)) && !congeladas.has(pacote)) {
          erros.push(
            `biblioteca de interface proibida: ${pacote} em ${workspace}; a interface é só do Design System Bivaque (Base UI). Remova a dependência; esta lista não aceita acréscimo.`,
          )
          continue
        }
        if (!permitidas.has(pacote)) {
          erros.push(
            `dependência fora da lista fechada: ${pacote} em ${workspace}; interface só pelo Design System; se for intencional, acrescente aqui com o motivo`,
          )
        }
      }
    }
  }
  return erros
}

const manifestosReais = () =>
  WORKSPACES.map((workspace) => {
    const caminho = join(root, workspace, "package.json")
    assert.equal(existsSync(caminho), true, `package.json ausente em ${workspace}`)
    return { workspace, manifesto: JSON.parse(readFileSync(caminho, "utf8")) }
  })

test("as dependências de todos os workspaces estão na lista fechada e fora da lista proibida", () => {
  const erros = analisarDependencias(manifestosReais())
  assert.deepEqual(erros, [], `\n${erros.join("\n")}\n`)
})

test("prova: um package.json com radix-ui reprova (a trava não é vacuamente verde)", () => {
  const falso = [{ workspace: "apps/web", manifesto: { dependencies: { "radix-ui": "^1.0.0" } } }]
  const erros = analisarDependencias(falso)
  assert.equal(erros.length, 1)
  assert.match(erros[0], /biblioteca de interface proibida: radix-ui em apps\/web/)
})

test("prova: biblioteca proibida reprova mesmo acrescentada à lista fechada", () => {
  const listaAdulterada = { ...LISTA_FECHADA, "apps/app": [...LISTA_FECHADA["apps/app"], "sonner"] }
  const falso = [{ workspace: "apps/app", manifesto: { devDependencies: { sonner: "^2.0.0" } } }]
  assert.equal(analisarDependencias(falso, listaAdulterada).length, 1)
})

test("prova: o legado congelado só vale em apps/web", () => {
  const falso = [
    { workspace: "apps/app", manifesto: { dependencies: { "lucide-react": "^1.0.0" } } },
  ]
  assert.equal(analisarDependencias(falso).length, 1)
})

test("prova: pacote comum fora da lista reprova com a mensagem de lista fechada", () => {
  const falso = [
    { workspace: "packages/domain", manifesto: { dependencies: { lodash: "^4.0.0" } } },
  ]
  const erros = analisarDependencias(falso)
  assert.equal(erros.length, 1)
  assert.match(erros[0], /dependência fora da lista fechada: lodash em packages\/domain/)
})
