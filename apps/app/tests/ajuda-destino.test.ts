import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { destinoEmRota } from "@/lib/dados/avisos"
import { caminhoDoAviso } from "@/src/avisos/destino"
import { progressoInicial } from "@/src/entrada/estrutura/fluxo"
import { decidirAcesso } from "@/src/sessao/guarda"
import type { Sessao } from "@/src/sessao/sessao"

const visitante: Sessao = { estado: "visitante" }
const conta: Sessao = { estado: "conta", escopo: "conta-a", nivel: 2 }

describe("aviso de resposta do chamado abre a Ajuda", () => {
  it("destinoEmRota aceita somente ?opcao= conhecida em Você", () => {
    expect(destinoEmRota("/app/voce?opcao=ajuda")).toEqual({
      nome: "voce",
      parametros: undefined,
      busca: "?opcao=ajuda",
    })
    expect(caminhoDoAviso("/app/voce?opcao=ajuda")).toEqual({
      nome: "voce",
      caminho: "/voce?opcao=ajuda",
    })
    expect(destinoEmRota("/app/voce")).toEqual({ nome: "voce", parametros: undefined })
    expect(caminhoDoAviso("/app/voce")).toEqual({ nome: "voce", caminho: "/voce" })
  })

  it("opção desconhecida, chave extra ou rota errada ficam sem link", () => {
    for (const destino of [
      "/app/voce?opcao=inventada",
      "/app/voce?opcao=ajuda&extra=1",
      "/app/voce?opcao=ajuda&opcao=ajuda",
      "/app/voce?opcao=",
      "/app/voce/extra?opcao=ajuda",
      "/app/comunidade?opcao=ajuda",
      "/app/voce?opcao=ajuda#topo",
    ]) {
      expect(destinoEmRota(destino), destino).toBeNull()
      expect(caminhoDoAviso(destino), destino).toBeNull()
    }
  })

  it("o service worker aceita o mesmo endereço da Ajuda", () => {
    const fonte = readFileSync(join(process.cwd(), "public/sw.js"), "utf8")
    expect(fonte).toContain('valor === "/app/voce?opcao=ajuda"')
  })
})

describe("guarda da Ajuda para visitante", () => {
  it("visitante abre /voce?opcao=ajuda, mas não as outras opções nem a raiz", () => {
    expect(decidirAcesso("voce", visitante, "?opcao=ajuda")).toEqual({ tipo: "mostrar" })
    expect(decidirAcesso("voce", visitante, "?opcao=ajuda&outro=1")).toEqual({
      tipo: "mostrar",
    })
    expect(decidirAcesso("voce", visitante, "?opcao=editar")).toEqual({ tipo: "convite" })
    expect(decidirAcesso("voce", visitante, "?opcao=ajuda2")).toEqual({ tipo: "convite" })
    expect(decidirAcesso("voce", visitante, "")).toEqual({ tipo: "convite" })
    expect(decidirAcesso("inicio", visitante, "?opcao=ajuda")).toEqual({ tipo: "convite" })
  })

  it("conta continua abrindo normalmente e quem está na entrada só abre a Ajuda", () => {
    expect(decidirAcesso("voce", conta, "?opcao=ajuda")).toEqual({ tipo: "mostrar" })
    const entrada: Sessao = {
      estado: "entrada",
      escopo: "conta-a",
      passo: "vinculo",
      nivel: 0,
      progresso: { ...progressoInicial(), autenticado: true, etapa: "vinculo" },
    }
    expect(decidirAcesso("voce", entrada, "?opcao=ajuda")).toEqual({ tipo: "mostrar" })
    expect(decidirAcesso("voce", entrada, "?opcao=ajuda&outro=1")).toEqual({ tipo: "mostrar" })
    for (const busca of ["", "?opcao=avisos", "?opcao=ajuda2", "?opcao=editar"]) {
      expect(decidirAcesso("voce", entrada, busca), busca).toEqual({
        tipo: "ir-para-entrada",
        estado: "vinculo",
      })
    }
    expect(decidirAcesso("inicio", entrada, "?opcao=ajuda")).toEqual({
      tipo: "ir-para-entrada",
      estado: "vinculo",
    })
    expect(decidirAcesso("comunidade", entrada)).toEqual({
      tipo: "ir-para-entrada",
      estado: "vinculo",
    })
  })
})
