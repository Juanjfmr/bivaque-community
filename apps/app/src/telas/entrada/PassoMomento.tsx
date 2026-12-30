import { type ReactNode, useState } from "react"
import { Botao, Campo, Entrada, ErroDoCampo } from "@/src/ds"
import { type CampoDaCidade, montarEscolhaDaCidade } from "@/src/entrada/cidade-canonica-regras"
import type { Momento, Progresso } from "@/src/entrada/estrutura/fluxo"
import { CatalogoDeCidades, type Municipio } from "./CatalogoDeCidades"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { PassoBairro } from "./PassoBairro"

/** O bairro de quem já mora na cidade, ou a data de quem está chegando ou de saída. */
export function PassoMomento({
  cidade,
  cidadeIbge,
  inicial,
  concluir,
  ocupado = false,
  bloqueado = false,
  erro = "",
  antes,
  barra,
  voltar,
}: {
  cidade: string
  cidadeIbge: string
  inicial?: Readonly<{ dataChegada: string; dataSaida: string }>
  concluir: (mudancas: Partial<Progresso>) => void
  ocupado?: boolean
  bloqueado?: boolean
  /** recusa do servidor ao gravar */
  erro?: string
  antes?: ReactNode
  barra?: 3
  voltar?: (() => void) | undefined
}) {
  const [tela, setTela] = useState<"momento" | "chegando" | "saindo">("momento")
  const [chegada, setChegada] = useState(inicial?.dataChegada ?? "")
  const [saida, setSaida] = useState(inicial?.dataSaida ?? "")
  const [destino, setDestino] = useState<Municipio | null>(null)
  const [falha, setFalha] = useState<{ campo: CampoDaCidade | null; texto: string } | null>(null)
  const erroDe = (campo: CampoDaCidade) => (falha?.campo === campo ? falha.texto : undefined)

  function mudar(proxima: typeof tela) {
    setFalha(null)
    setTela(proxima)
  }

  function enviar(momento: Momento, bairro: string | null = null) {
    const escolha = montarEscolhaDaCidade({
      uf: null,
      cidadeIbge,
      cidadeNome: cidade || "Cidade escolhida",
      momento,
      dataChegada: chegada,
      dataSaida: saida,
      destinoIbge: destino?.ibgeCode ?? "",
    })
    if (!escolha.ok) {
      setFalha({ campo: escolha.campo, texto: escolha.texto })
      if (escolha.campo === "dataChegada") document.getElementById("entrada-chegada")?.focus()
      if (escolha.campo === "dataSaida") document.getElementById("entrada-saida")?.focus()
      return
    }
    setFalha(null)
    concluir({ ...escolha.mudancas, bairro })
  }

  if (tela === "momento")
    return (
      <PassoBairro
        cidadeIbge={cidadeIbge}
        antes={antes}
        barra={barra}
        bloqueado={bloqueado}
        erro={falha?.texto || erro}
        voltar={ocupado ? undefined : voltar}
        morar={(bairro) => enviar("morando", bairro)}
        mudar={mudar}
      />
    )

  const chegando = tela === "chegando"
  return (
    <MolduraDaEntrada
      passo={tela}
      titulo={chegando ? "Quando você chega?" : "Quando você sai?"}
      descricao="Uma data aproximada já ajuda."
      barra={barra}
      voltar={ocupado ? undefined : () => mudar("momento")}
    >
      <form
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          enviar(tela)
        }}
      >
        {chegando ? (
          <Campo id="entrada-chegada" rotulo="Data da chegada" erro={erroDe("dataChegada")}>
            <Entrada
              type="date"
              value={chegada}
              disabled={ocupado}
              onChange={(evento) => {
                setChegada(evento.target.value)
                setFalha(null)
              }}
            />
          </Campo>
        ) : (
          <>
            <Campo id="entrada-saida" rotulo="Data da saída" erro={erroDe("dataSaida")}>
              <Entrada
                type="date"
                value={saida}
                disabled={ocupado}
                onChange={(evento) => {
                  setSaida(evento.target.value)
                  setFalha(null)
                }}
              />
            </Campo>
            <CatalogoDeCidades
              id="entrada-destino"
              rotulo="Cidade de destino"
              escolhido={destino}
              disabled={ocupado}
              erro={erroDe("destinoIbge")}
              escolher={(escolhida) => {
                setDestino(escolhida)
                setFalha(null)
              }}
            />
          </>
        )}
        <ErroDoCampo>{erro}</ErroDoCampo>
        <Botao type="submit" cheio tamanho="g" carregando={ocupado} disabled={bloqueado}>
          Continuar
        </Botao>
      </form>
    </MolduraDaEntrada>
  )
}
