import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import {
  lerMinhaOferta,
  type MinhaOferta,
  publicarOferta,
  retirarOferta,
} from "@/lib/dados/ofertas"
import { Botao, Campo, Entrada, ErroDoCampo, Icon } from "@/src/ds"
import {
  chaveDasOfertas,
  erroDaOferta,
  linkParaMandar,
  PRECO_MAXIMO,
  TEXTO_MAXIMO,
} from "@/src/hoje/oferta"
import { chaveDaParte, useEnvio } from "./useEnvio"

/** "O que tem hoje?": publicar leva segundos, repetir a última é um toque e some sozinho. */
export function HojeDoDono({
  escopo,
  negocio,
  avisar,
}: {
  escopo: string
  negocio: Readonly<{ id: string; nome: string }>
  avisar: (texto: string) => void
}) {
  const cliente = useQueryClient()
  const chave = ["meu-negocio", escopo, "hoje"] as const
  const { data } = useQuery({
    queryKey: chave,
    queryFn: ({ signal }) => lerMinhaOferta({ signal }),
    retry: false,
  })
  const envio = useEnvio(chaveDaParte(escopo, "oferta"))
  const [texto, setTexto] = useState("")
  const [preco, setPreco] = useState("")

  const gravar = async (fazer: () => Promise<MinhaOferta | null>, aviso: string) => {
    const resultado = await envio.executar("hoje", fazer)
    if (resultado.tipo !== "enviado") return
    cliente.setQueryData(chave, resultado.valor)
    void cliente.invalidateQueries({ queryKey: chaveDasOfertas(escopo) })
    setTexto("")
    setPreco("")
    avisar(aviso)
  }
  const publicar = (oQue: string, quanto: string) => {
    const erro = erroDaOferta(oQue, quanto)
    if (erro !== null) return envio.setErro(erro)
    void gravar(
      () => publicarOferta({ texto: oQue.trim(), preco: quanto.trim() }),
      "No ar até o fim do dia.",
    )
  }

  return (
    <section
      aria-label="O que tem hoje"
      className="rounded-folha bg-secondary p-4 text-secondary-foreground"
    >
      <h2 className="flex items-center gap-2 text-subtitulo font-semibold">
        <Icon name="storefront" />O que tem hoje?
      </h2>
      {data?.noAr ? (
        <>
          <p className="mt-2 text-corpo wrap-break-word">
            {[data.texto, data.preco].filter(Boolean).join(", ")}
          </p>
          <p className="text-corpo-p">No ar até o fim do dia.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Botao
              icone="share"
              onClick={() =>
                window.open(
                  linkParaMandar({
                    negocio: negocio.id,
                    nome: negocio.nome,
                    texto: data.texto,
                    preco: data.preco,
                  }),
                  "_blank",
                  "noopener,noreferrer",
                )
              }
            >
              Mandar no WhatsApp
            </Botao>
            <Botao
              variante="texto"
              carregando={envio.enviando}
              textoCarregando="Retirando"
              onClick={() => void gravar(retirarOferta, "Aviso retirado.")}
            >
              Acabou, retirar
            </Botao>
          </div>
          {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}
        </>
      ) : (
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(evento) => {
            evento.preventDefault()
            publicar(texto, preco)
          }}
        >
          <p className="mt-1 text-corpo-p">Aparece na primeira tela das famílias, só hoje.</p>
          {data != null && (
            <Botao
              variante="tonal"
              icone="history"
              className="h-auto min-h-12 justify-self-start py-2 whitespace-normal"
              disabled={envio.enviando}
              onClick={() => publicar(data.texto, data.preco ?? "")}
            >
              Repetir: {data.texto}
            </Botao>
          )}
          <Campo id="hoje-texto" rotulo="O que você tem">
            <Entrada
              id="hoje-texto"
              value={texto}
              maxLength={TEXTO_MAXIMO}
              placeholder="Ex.: bolo de pote de chocolate"
              onChange={(evento) => {
                envio.setErro("")
                setTexto(evento.target.value)
              }}
            />
          </Campo>
          <Campo id="hoje-preco" rotulo="Preço (opcional)">
            <Entrada
              id="hoje-preco"
              value={preco}
              maxLength={PRECO_MAXIMO}
              onChange={(evento) => {
                envio.setErro("")
                setPreco(evento.target.value)
              }}
            />
          </Campo>
          {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}
          <Botao type="submit" cheio carregando={envio.enviando} textoCarregando="Publicando">
            Publicar para hoje
          </Botao>
        </form>
      )}
    </section>
  )
}
