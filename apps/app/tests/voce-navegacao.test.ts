import { describe, expect, it } from "vitest"
import { rotaPeloCaminho, rotaPorNome } from "@/lib/navegacao/rotas"
import { abaDoCaminho } from "@/src/navegacao/abas"
import { tituloDaPagina } from "@/src/navegacao/titulo"
import { ehSecaoDoVoce, OPCOES_DE_VOCE, opcaoDaUrl, SECOES_DO_VOCE } from "@/src/voce/opcoes"

describe("opções da área Você", () => {
  it("cada opção do menu aponta para o lugar certo", () => {
    const hrefs = Object.fromEntries(OPCOES_DE_VOCE.map((opcao) => [opcao.titulo, opcao.href]))
    expect(hrefs).toEqual({
      "Editar perfil": "/voce?opcao=editar",
      "Minhas contribuições": "/voce?opcao=contribuicoes",
      Salvos: "/salvos",
      "Sua cidade": "/voce?opcao=cidade",
      "Guia da cidade": "/guia",
      "Minha mudança": "/mudanca",
      "Meu negócio": "/meu-negocio",
      "Preferências de aviso": "/voce?opcao=avisos",
      Família: "/voce?opcao=familia",
      "Pessoas bloqueadas": "/bloqueados",
      "Força e unidade": "/voce?opcao=forca-om",
      "O que as outras famílias veem": "/voce?opcao=privacidade",
      "Conta e privacidade": "/voce?opcao=conta",
      Ajuda: "/voce?opcao=ajuda",
    })
  })

  it("o endereço diz qual opção está aberta, inclusive a verificação fora do menu", () => {
    expect(opcaoDaUrl("/voce", "")).toBeNull()
    expect(opcaoDaUrl("/voce", "?opcao=editar")).toBe("editar")
    expect(opcaoDaUrl("/voce", "?opcao=contribuicoes&outro=1")).toBe("contribuicoes")
    expect(opcaoDaUrl("/voce", "?opcao=verificacao")).toBe("verificacao")
    expect(opcaoDaUrl("/voce", "?opcao=ajuda")).toBe("ajuda")
    expect(opcaoDaUrl("/voce", "?opcao=inventada")).toBeNull()
    expect(opcaoDaUrl("/voce", "?mudar=abc")).toBe("cidade")
    expect(opcaoDaUrl("/voce", "?opcao=editar&mudar=abc")).toBe("editar")
    expect(opcaoDaUrl("/salvos", "")).toBe("salvos")
    expect(opcaoDaUrl("/bloqueados", "")).toBe("bloqueados")
    expect(opcaoDaUrl("/outra", "?opcao=editar")).toBeNull()
  })

  it("só as seções do Você viram tela interna; salvos, bloqueados e verificação têm regra própria", () => {
    for (const secao of SECOES_DO_VOCE) expect(ehSecaoDoVoce(secao)).toBe(true)
    expect(ehSecaoDoVoce("ajuda")).toBe(true)
    expect(ehSecaoDoVoce("salvos")).toBe(false)
    expect(ehSecaoDoVoce("bloqueados")).toBe(false)
    expect(ehSecaoDoVoce(null)).toBe(false)
    expect(ehSecaoDoVoce("inventada")).toBe(false)
  })

  it("Salvos, bloqueados e a exclusão usam o catálogo existente", () => {
    expect(rotaPorNome("salvos")).toMatchObject({ caminho: "/salvos", titulo: "Salvos" })
    expect(rotaPorNome("bloqueados")).toMatchObject({
      caminho: "/bloqueados",
      titulo: "Pessoas bloqueadas",
    })
    expect(rotaPorNome("apagar-conta")).toMatchObject({
      caminho: "/apagar-conta",
      titulo: "Excluir conta",
    })
    expect(rotaPeloCaminho("/salvos")?.nome).toBe("salvos")
    expect(tituloDaPagina("/salvos")).toBe("Salvos · Bivaque")
    expect(tituloDaPagina("/bloqueados")).toBe("Pessoas bloqueadas · Bivaque")
    expect(tituloDaPagina("/apagar-conta")).toBe("Excluir conta · Bivaque")
    expect(tituloDaPagina("/voce")).toBe("Você · Bivaque")
  })

  it("o Você e Pessoas bloqueadas acendem a aba Você", () => {
    expect(abaDoCaminho("/voce")).toBe("voce")
    expect(abaDoCaminho("/bloqueados")).toBe("voce")
    expect(abaDoCaminho("/salvos")).toBe("voce")
  })
})
