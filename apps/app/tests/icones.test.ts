import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
  GRUPOS_DE_ICONE,
  iconeDeDado,
  ligadura,
  NOMES_DE_ICONE,
  nomeDeIconeValido,
} from "../lib/icones"

const raiz = join(import.meta.dirname, "..", "..", "..")

function bytes(caminho: string): Buffer {
  return readFileSync(join(raiz, caminho))
}

describe("os 100 ícones do inventário (§9)", () => {
  it("são 100, distintos, nos cinco grupos do inventário", () => {
    expect(NOMES_DE_ICONE.length).toBe(100)
    expect(new Set(NOMES_DE_ICONE).size).toBe(100)
    expect(GRUPOS_DE_ICONE["9.1"].length).toBe(17)
    expect(GRUPOS_DE_ICONE["9.2"].length).toBe(5)
    expect(GRUPOS_DE_ICONE["9.3"].length).toBe(29)
    expect(GRUPOS_DE_ICONE["9.4"].length).toBe(26)
    expect(GRUPOS_DE_ICONE["9.5"].length).toBe(23)
  })

  it("a ligadura é o próprio nome, e só nome do inventário vale", () => {
    for (const nome of NOMES_DE_ICONE) {
      expect(ligadura(nome)).toBe(nome)
      expect(nomeDeIconeValido(nome)).toBe(true)
    }
    expect(nomeDeIconeValido("procurar")).toBe(false)
    expect(nomeDeIconeValido(undefined)).toBe(false)
  })

  it("nome vindo de dado cai no mesmo conjunto, ou no ícone de reserva", () => {
    expect(iconeDeDado("badge")).toBe("badge")
    expect(iconeDeDado("nada-a-ver")).toBe("photo_camera")
    expect(iconeDeDado(null)).toBe("photo_camera")
  })
})

describe("as fontes locais distribuídas pelo app", () => {
  it("distribui as três fontes como WOFF2 válidas", () => {
    const nomes = ["material-symbols-outlined", "noto-sans", "noto-serif"]
    for (const nome of nomes) {
      const local = bytes(`apps/app/public/fonts/${nome}.woff2`)
      expect(local.subarray(0, 4).toString("ascii"), nome).toBe("wOF2")
      expect(local.readUInt32BE(8), nome).toBe(local.byteLength)
    }
  })

  it("a fonte de símbolos cobre os 100 nomes do inventário", () => {
    // A lista de glifos do subconjunto vem do arquivo que o apps/web já publica
    // — o mesmo byte a byte que o app serve. Sem isso, um nome do inventário
    // poderia não existir na fonte e desenhar nada, sem nada falhar.
    const glifos = new Set(
      readFileSync(
        join(raiz, "apps", "web", "app", "fonts", "material-symbols-outlined-subset.txt"),
        "utf8",
      )
        .split(/\s+/)
        .filter((linha) => linha !== ""),
    )
    const ausentes = NOMES_DE_ICONE.filter((nome) => !glifos.has(nome))
    expect(ausentes).toEqual([])
    expect(
      bytes("apps/app/public/fonts/material-symbols-outlined.woff2").equals(
        bytes("apps/web/app/fonts/material-symbols-outlined-subset.woff2"),
      ),
    ).toBe(true)
  })
})
