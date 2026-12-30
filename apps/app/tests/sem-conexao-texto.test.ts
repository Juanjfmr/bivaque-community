import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { FalhaDaApi } from "@/lib/api/cliente"
import * as ds from "@/src/ds"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"

describe("sem conexão: o app não envia nada sozinho e não promete isso", () => {
  it("a tela sem conexão diz para tentar de novo", () => {
    const html = renderToStaticMarkup(
      createElement(ErroDeLeitura, {
        erro: new FalhaDaApi("rede", 0, null, null as never),
        tentar: () => undefined,
      }),
    )
    expect(html).toContain("Sem conexão")
    expect(html).toContain("O app não envia nada sozinho: tente de novo quando a internet voltar.")
  })

  it("nenhum texto do Design System promete envio depois", () => {
    const textos = JSON.stringify([
      ds.TEXTOS,
      ds.TEXTOS_DO_MOLDE,
      ds.ESTADOS_DAS_TELAS,
      String(ds.RodapeFormulario),
    ])
    expect(textos).not.toMatch(/sai sozinh|sai quando|enviaremos quando|esperando a internet/i)
  })
})
