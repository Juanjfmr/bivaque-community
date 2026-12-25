import { type ReactNode, useEffect, useState } from "react"
import { CampoBusca, ErroDoCampo, GrupoEscolha, LinhaEscolha } from "@/src/ds"
import {
  acharBairros,
  bairroEscrito,
  carregarBairros,
  primeirosBairros,
  vilaDaCidade,
} from "@/src/entrada/bairros"
import { simplificar, ufDoCodigo } from "@/src/entrada/cidades-conhecidas"
import { Chega, MolduraDaEntrada } from "./MolduraDaEntrada"

/** O bairro é opcional e fica só no perfil da própria pessoa. */
export function PassoBairro({
  cidadeIbge,
  antes,
  barra,
  bloqueado,
  erro,
  voltar,
  morar,
  mudar,
}: {
  cidadeIbge: string
  antes?: ReactNode
  barra?: 3 | undefined
  bloqueado: boolean
  erro: string
  voltar?: (() => void) | undefined
  morar: (bairro: string | null) => void
  mudar: (situacao: "chegando" | "saindo") => void
}) {
  const [texto, setTexto] = useState("")
  const [bairros, setBairros] = useState<readonly string[]>([])
  const digitado = texto.trim()
  const buscando = digitado.length > 1
  const vila = vilaDaCidade(cidadeIbge)
  const achados = buscando ? acharBairros(digitado, bairros, vila) : []
  const escrito = bairroEscrito(digitado)
  const jaListado = achados.some((nome) => simplificar(nome) === simplificar(digitado))
  const primeiros = primeirosBairros(cidadeIbge, bairros)

  // Sem a lista, a pessoa ainda escreve o bairro ou segue sem dizer.
  useEffect(() => {
    let vale = true
    void carregarBairros(ufDoCodigo(cidadeIbge), cidadeIbge)
      .then((lista) => vale && setBairros(lista))
      .catch(() => undefined)
    return () => {
      vale = false
    }
  }, [cidadeIbge])

  const linha = (nome: string) => (
    <LinhaEscolha
      key={nome}
      icone={nome === vila ? "holiday_village" : "location_on"}
      titulo={nome}
      disabled={bloqueado}
      onClick={() => morar(nome)}
    />
  )

  return (
    <MolduraDaEntrada
      passo="momento"
      titulo="Em que bairro você mora?"
      descricao="O que está à venda perto de você ganha destaque."
      antes={antes}
      barra={barra}
      voltar={voltar}
    >
      <form
        onSubmit={(evento) => {
          evento.preventDefault()
          const escolhido = achados[0] ?? escrito
          if (!bloqueado && buscando && escolhido !== "") morar(escolhido)
        }}
      >
        <CampoBusca
          valor={texto}
          onChange={setTexto}
          placeholder="Escreva seu bairro"
          rotulo="Escreva seu bairro"
        />
      </form>
      <ErroDoCampo>{erro}</ErroDoCampo>
      {buscando ? (
        achados.length > 0 || escrito !== "" ? (
          <GrupoEscolha>
            {achados.map(linha)}
            {!jaListado && escrito !== "" && (
              <LinhaEscolha
                icone="location_on"
                titulo={escrito}
                descricao="Usar este bairro"
                disabled={bloqueado}
                onClick={() => morar(escrito)}
              />
            )}
          </GrupoEscolha>
        ) : (
          <p role="status" className="px-1 text-corpo text-muted-foreground">
            Escreva o nome do bairro, sem CEP.
          </p>
        )
      ) : (
        <>
          {vila !== null && (
            <Chega i={0}>
              <LinhaEscolha
                cartao
                destaque
                icone="holiday_village"
                titulo={vila}
                descricao="Vila Militar"
                disabled={bloqueado}
                onClick={() => morar(vila)}
              />
            </Chega>
          )}
          {primeiros.length > 0 && (
            <Chega i={1}>
              <GrupoEscolha>{primeiros.map(linha)}</GrupoEscolha>
            </Chega>
          )}
          <Chega i={2}>
            <GrupoEscolha>
              <LinhaEscolha
                icone="local_shipping"
                titulo="Ainda estou de mudança"
                disabled={bloqueado}
                onClick={() => mudar("chegando")}
              />
              <LinhaEscolha
                icone="location_city"
                titulo="Prefiro não dizer"
                disabled={bloqueado}
                onClick={() => morar(null)}
              />
              <LinhaEscolha
                icone="location_on"
                titulo="Estou de saída para outra cidade"
                disabled={bloqueado}
                onClick={() => mudar("saindo")}
              />
            </GrupoEscolha>
          </Chega>
        </>
      )}
      <p className="text-center text-corpo-p text-balance text-muted-foreground">
        Basta a sua palavra. As outras famílias não veem seu bairro.
      </p>
    </MolduraDaEntrada>
  )
}
