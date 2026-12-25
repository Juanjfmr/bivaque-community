import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { lerMunicipiosDaUf } from "@/lib/dados/cidade"
import { Botao, CampoBusca, ErroDoCampo, GrupoEscolha, LinhaEscolha } from "@/src/ds"
import { acharCidades, carregarCidadesDoBrasil } from "@/src/entrada/cidades"
import {
  type CidadeConhecida,
  CONHECIDAS,
  nomeDoEstado,
  simplificar,
} from "@/src/entrada/cidades-conhecidas"
import { mensagemDaFalha } from "@/src/entrada/respostas"
import { CatalogoDeCidades, type Municipio } from "./CatalogoDeCidades"
import { Chega, MolduraDaEntrada } from "./MolduraDaEntrada"

const MANAUS: CidadeConhecida = { nome: "Manaus", uf: "AM" }

/** A cidade em um toque: Manaus, o nome escrito ou o estado. Vale antes e depois da conta. */
export function PassoCidade({
  escolher,
  ocupado = false,
  conectado,
  erro,
  barra,
  voltar,
}: {
  escolher: (cidade: Municipio) => void
  ocupado?: boolean
  conectado: boolean
  erro?: string
  barra?: 1
  voltar?: (() => void) | undefined
}) {
  const cliente = useQueryClient()
  const [texto, setTexto] = useState("")
  const [cidades, setCidades] = useState(CONHECIDAS)
  const [porEstado, setPorEstado] = useState(false)
  const [abrindo, setAbrindo] = useState(false)
  const [falha, setFalha] = useState("")
  const emCurso = useRef(false)
  const digitado = texto.trim()
  const buscando = digitado.length > 1 && !porEstado
  const achadas = buscando ? acharCidades(digitado, cidades) : []
  const eManaus = ({ nome, uf }: CidadeConhecida) => nome === MANAUS.nome && uf === MANAUS.uf
  const comManaus = !buscando || achadas.some(eManaus)
  const outras = achadas.filter((cidade) => !eManaus(cidade))
  const parado = ocupado || abrindo || !conectado

  // A lista do Brasil só vem quando a pessoa começa a escrever; sem ela, valem as conhecidas.
  const escrevendo = digitado !== ""
  useEffect(() => {
    if (!escrevendo) return
    let vale = true
    void carregarCidadesDoBrasil()
      .then((lista) => vale && setCidades(lista))
      .catch(() => undefined)
    return () => {
      vale = false
    }
  }, [escrevendo])

  /** O nome vira o município do catálogo: o código IBGE é o do servidor. */
  async function abrir(cidade: CidadeConhecida) {
    if (emCurso.current || parado) return
    emCurso.current = true
    setAbrindo(true)
    setFalha("")
    try {
      const municipios = await cliente.fetchQuery({
        queryKey: ["entrada", "municipios", cidade.uf],
        queryFn: ({ signal }) => lerMunicipiosDaUf(cidade.uf, { signal }),
        staleTime: Number.POSITIVE_INFINITY,
        retry: false,
      })
      const achado = municipios.find(({ nome }) => simplificar(nome) === simplificar(cidade.nome))
      if (achado === undefined)
        setFalha("Não achamos essa cidade no catálogo. Escolha pelo estado.")
      else escolher({ ...achado, uf: cidade.uf })
    } catch (motivo) {
      setFalha(mensagemDaFalha(motivo, "Não foi possível abrir essa cidade agora. Tente de novo."))
    } finally {
      emCurso.current = false
      setAbrindo(false)
    }
  }

  return (
    <MolduraDaEntrada
      passo="cidade"
      titulo="Em que cidade você mora?"
      descricao="Se está de mudança, escolha a cidade para onde vai."
      barra={barra}
      voltar={ocupado ? undefined : voltar}
    >
      <form
        onSubmit={(evento) => {
          evento.preventDefault()
          const primeira = comManaus && buscando ? MANAUS : outras[0]
          if (primeira !== undefined) void abrir(primeira)
        }}
      >
        <CampoBusca
          valor={texto}
          onChange={(valor) => {
            setTexto(valor)
            setFalha("")
          }}
          placeholder="Escreva sua cidade"
          rotulo="Escreva sua cidade"
        />
      </form>
      <ErroDoCampo>{falha || erro}</ErroDoCampo>
      {porEstado ? (
        <CatalogoDeCidades
          id="entrada-cidade"
          rotulo="Cidade"
          escolhido={null}
          termo={digitado}
          disabled={parado}
          escolher={(cidade) => cidade && escolher(cidade)}
        />
      ) : (
        <>
          {comManaus && (
            <Chega i={0}>
              <LinhaEscolha
                cartao
                destaque
                icone="location_city"
                titulo={MANAUS.nome}
                descricao={nomeDoEstado(MANAUS.uf)}
                disabled={parado}
                onClick={() => void abrir(MANAUS)}
              />
            </Chega>
          )}
          {outras.length > 0 && (
            <GrupoEscolha>
              {outras.map((cidade) => (
                <LinhaEscolha
                  key={cidade.nome + cidade.uf}
                  icone="location_on"
                  titulo={`${cidade.nome}, ${cidade.uf}`}
                  disabled={parado}
                  onClick={() => void abrir(cidade)}
                />
              ))}
            </GrupoEscolha>
          )}
          {buscando && achadas.length === 0 && (
            <p role="status" className="px-1 text-corpo text-muted-foreground">
              Escolha o estado para achar “{digitado}”.
            </p>
          )}
        </>
      )}
      <Botao variante="texto" cheio onClick={() => setPorEstado(!porEstado)}>
        {porEstado ? "Voltar para a busca" : "Escolher pelo estado"}
      </Botao>
      {!buscando && !porEstado && (
        <p className="text-center text-corpo-p text-balance text-muted-foreground">
          O Bivaque é para o Brasil todo.
        </p>
      )}
    </MolduraDaEntrada>
  )
}
