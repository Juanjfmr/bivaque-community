import { describe, expect, it } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import { EXPLICACAO_MAX, MOTIVOS_DO_ANUNCIO } from "@/lib/dados/denuncias"
import {
  DENUNCIA_ENVIADA,
  falhaDaDenuncia,
  motivoDaDenunciaDoAnuncio,
  NOTA_MAXIMA,
} from "@/src/desapegos/denuncia"

describe("denúncia do anúncio: contrato do cliente de dados", () => {
  it("usa os motivos do anúncio e o mesmo limite de explicação da denúncia", () => {
    expect(NOTA_MAXIMA).toBe(EXPLICACAO_MAX)
    expect(NOTA_MAXIMA).toBe(300)
    for (const motivo of MOTIVOS_DO_ANUNCIO) {
      expect(motivoDaDenunciaDoAnuncio(motivo.rotulo)).toBe(motivo.valor)
    }
    expect(motivoDaDenunciaDoAnuncio("Outro")).toBe("outro")
    expect(motivoDaDenunciaDoAnuncio("rótulo desconhecido")).toBe("outro")
    expect(DENUNCIA_ENVIADA).toBe("Recebemos sua denúncia. Vamos analisar.")
  })

  it("classifica cada falha do envio no estado da tela", () => {
    expect(falhaDaDenuncia(new FalhaDaApi("nao-encontrado", 404))).toEqual({
      tipo: "saiu-do-ar",
    })
    expect(
      falhaDaDenuncia(
        new FalhaDaApi(
          "nao-encontrado",
          404,
          "alvo-invalido",
          "Este conteúdo não está mais disponível.",
        ),
      ),
    ).toEqual({ tipo: "saiu-do-ar" })
    expect(falhaDaDenuncia(new FalhaDaApi("conflito", 409, "ja-denunciado"))).toEqual({
      tipo: "ja-denunciado",
      texto: "Você já denunciou este anúncio. A denúncia anterior segue em análise.",
    })
    expect(falhaDaDenuncia(new FalhaDaApi("rede", 0))).toEqual({
      tipo: "sem-conexao",
      texto: "Sem conexão. Confira a internet e tente de novo.",
    })
    expect(falhaDaDenuncia(new FalhaDaApi("sem-sessao", 401))).toEqual({
      tipo: "sessao-vencida",
      texto: "Sua sessão expirou. Entre de novo para continuar.",
    })
    expect(falhaDaDenuncia(new FalhaDaApi("recusado", 403))).toEqual({
      tipo: "sem-permissao",
      texto: "Sua conta não pode denunciar este anúncio.",
    })
    expect(
      falhaDaDenuncia(
        new FalhaDaApi(
          "recusado",
          403,
          "proprio-conteudo",
          "Você não pode denunciar o seu próprio conteúdo.",
        ),
      ),
    ).toEqual({
      tipo: "sem-permissao",
      texto: "Você não pode denunciar o seu próprio conteúdo.",
    })
    expect(falhaDaDenuncia(new FalhaDaApi("limite", 429))).toEqual({
      tipo: "outra",
      texto: "Muitas tentativas seguidas. Espere um pouco.",
    })
    expect(
      falhaDaDenuncia(new FalhaDaApi("indisponivel", 503, "escrita-indisponivel", "Sem servidor.")),
    ).toEqual({ tipo: "outra", texto: "Sem servidor." })
    expect(falhaDaDenuncia(new Error("x"))).toEqual({
      tipo: "outra",
      texto: "Não foi possível enviar a denúncia. Tente de novo.",
    })
  })
})
