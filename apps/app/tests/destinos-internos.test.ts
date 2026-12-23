import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import { BLOCOS_COM_TELA } from "@/src/telas/explorar/blocos-sem-tela"

/**
 * Um destino interno só pode apontar para uma tela que existe no roteador.
 * Blocos escondidos em `BLOCOS_COM_TELA` (tela ainda não existe) não contam
 * como destino vivo: quando a flag vira true, o destino precisa existir.
 */

const RAIZ = join(import.meta.dirname, "..")
const SRC = join(RAIZ, "src")

function arquivos(dir: string, achados: string[] = []): string[] {
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const caminho = join(dir, entrada.name)
    if (entrada.isDirectory()) arquivos(caminho, achados)
    else if (/\.(?:ts|tsx)$/.test(entrada.name)) achados.push(caminho)
  }
  return achados
}

function caminhosDoRoteador(): string[] {
  const fonte = readFileSync(join(SRC, "roteador.tsx"), "utf8")
  return [...fonte.matchAll(/path:\s*"([^"]+)"/g)].flatMap((m) =>
    m[1] === undefined ? [] : [m[1]],
  )
}

function coincide(caminho: string, molde: string): boolean {
  if (molde === caminho) return true
  const partesCaminho = caminho.split("/")
  const partesMolde = molde.split("/")
  if (partesCaminho.length !== partesMolde.length) return false
  return partesMolde.every((parte, indice) => {
    const valor = partesCaminho[indice]
    if (parte.startsWith("$")) return valor !== undefined && valor !== ""
    return parte === valor
  })
}

const ROTAS = caminhosDoRoteador()

function existeNoRoteador(caminho: string): boolean {
  return ROTAS.some((molde) => coincide(caminho, molde))
}

const FLAG_DE: Readonly<Record<string, keyof typeof BLOCOS_COM_TELA>> = {
  evento: "evento",
  grupo: "grupo",
  guia: "guia",
  verbete: "guia",
}

function escondido(nome: string): boolean {
  const flag = FLAG_DE[nome]
  return flag !== undefined && BLOCOS_COM_TELA[flag] === false
}

function limparDestino(bruto: string): string {
  let caminho = bruto.split(/[?#]/)[0] ?? ""
  if (caminho.startsWith("/app/")) caminho = caminho.slice(4)
  if (caminho === "/app") caminho = "/"
  return caminho
}

describe("destinos internos existem no roteador", () => {
  it("lê o roteador e conhece as rotas reais", () => {
    expect(ROTAS).toContain("/mudanca")
    expect(ROTAS).toContain("/perguntar")
    expect(existeNoRoteador("/negocio/abc")).toBe(true)
    expect(existeNoRoteador("/rota-que-nao-existe")).toBe(false)
  })

  it("todo ir(nome) de useIrPara resolve num caminho que existe no roteador", () => {
    const erros: string[] = []
    for (const arquivo of arquivos(SRC)) {
      const fonte = readFileSync(arquivo, "utf8")
      if (!fonte.includes("useIrPara")) continue
      for (const achado of fonte.matchAll(/\bir\(\s*["']([a-z0-9-]+)["']/g)) {
        const nome = achado[1]
        if (nome === undefined) continue
        if (escondido(nome)) continue
        const rota = rotaPorNome(nome)
        if (rota === undefined) {
          erros.push(`${arquivo}: ir("${nome}") sem rota no catálogo`)
          continue
        }
        if (!existeNoRoteador(rota.caminho)) {
          erros.push(`${arquivo}: ir("${nome}") aponta para ${rota.caminho}, fora do roteador`)
        }
      }
    }
    expect(erros).toEqual([])
  })

  it("todo caminho montado pelo catálogo existe no roteador", () => {
    const erros: string[] = []
    for (const arquivo of arquivos(SRC)) {
      const fonte = readFileSync(arquivo, "utf8")
      for (const achado of fonte.matchAll(
        /(?:caminhoComParametros|urlPublica)\(\s*["']([a-z0-9-]+)["']/g,
      )) {
        const nome = achado[1]
        if (nome === undefined || escondido(nome)) continue
        const rota = rotaPorNome(nome)
        if (rota === undefined) {
          erros.push(`${arquivo}: ${nome} sem rota no catálogo`)
          continue
        }
        if (!existeNoRoteador(rota.caminho)) {
          erros.push(`${arquivo}: ${nome} aponta para ${rota.caminho}, fora do roteador`)
        }
      }
    }
    expect(erros).toEqual([])
  })

  it("todo href interno literal aponta para uma tela do roteador", () => {
    const erros: string[] = []
    for (const arquivo of arquivos(SRC)) {
      if (arquivo.includes(`${join("src", "dev")}`)) continue
      const fonte = readFileSync(arquivo, "utf8")
      for (const achado of fonte.matchAll(
        /href(?::\s*|\s*=\s*)[{"`]?\s*["'`](\/[^"'`}\s]*)["'`]/g,
      )) {
        const bruto = achado[1]
        if (bruto === undefined) continue
        const caminho = limparDestino(bruto)
        if (caminho.startsWith("/api/") || caminho === "/api") continue
        if (!existeNoRoteador(caminho)) {
          erros.push(`${arquivo}: href "${bruto}" fora do roteador`)
        }
      }
    }
    expect(erros).toEqual([])
  })
})
