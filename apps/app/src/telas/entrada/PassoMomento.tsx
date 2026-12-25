import { type ReactNode, useState } from "react"
import { Botao, Campo, Entrada, ErroDoCampo, GrupoEscolha, LinhaEscolha } from "@/src/ds"
import { type CampoDaCidade, montarEscolhaDaCidade } from "@/src/entrada/cidade-canonica-regras"
import type { Momento, Progresso } from "@/src/entrada/estrutura/fluxo"
import { CatalogoDeCidades, type Municipio } from "./CatalogoDeCidades"
import { Chega, MolduraDaEntrada } from "./MolduraDaEntrada"

/** Já mora, está chegando ou está de saída: a pergunta de onde a pessoa está. */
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

  function enviar(momento: Momento) {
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
    concluir(escolha.mudancas)
  }

  if (tela === "momento")
    return (
      <MolduraDaEntrada
        passo="momento"
        titulo="Você já mora na cidade?"
        descricao="Quem está de mudança vê um passo a passo da chegada."
        antes={antes}
        barra={barra}
        voltar={ocupado ? undefined : voltar}
      >
        <Chega i={0}>
          <LinhaEscolha
            cartao
            destaque
            icone="location_city"
            titulo="Já moro na cidade"
            {...(cidade ? { descricao: cidade } : {})}
            disabled={bloqueado}
            onClick={() => enviar("morando")}
          />
        </Chega>
        <Chega i={1}>
          <GrupoEscolha>
            <LinhaEscolha
              icone="local_shipping"
              titulo="Ainda estou de mudança"
              disabled={bloqueado}
              onClick={() => mudar("chegando")}
            />
            <LinhaEscolha
              icone="location_on"
              titulo="Estou de saída para outra cidade"
              disabled={bloqueado}
              onClick={() => mudar("saindo")}
            />
          </GrupoEscolha>
        </Chega>
        <ErroDoCampo>{falha?.texto || erro}</ErroDoCampo>
      </MolduraDaEntrada>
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
