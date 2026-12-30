import { Botao, CampoBusca, ErroDoCampo, GrupoEscolha, LinhaEscolha } from "@/src/ds"
import { type CidadeConhecida, nomeDoEstado } from "@/src/entrada/cidades-conhecidas"
import { useBuscaDeCidade } from "@/src/entrada/useBuscaDeCidade"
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
  const busca = useBuscaDeCidade({ escolher, parado: ocupado || !conectado })
  const { digitado, porEstado, buscando, achadas, parado, abrir } = busca
  const eManaus = ({ nome, uf }: CidadeConhecida) => nome === MANAUS.nome && uf === MANAUS.uf
  const comManaus = !buscando || achadas.some(eManaus)
  const outras = achadas.filter((cidade) => !eManaus(cidade))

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
          valor={busca.texto}
          onChange={busca.escrever}
          placeholder="Escreva sua cidade"
          rotulo="Escreva sua cidade"
        />
      </form>
      <ErroDoCampo>{busca.falha || erro}</ErroDoCampo>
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
      <Botao variante="texto" cheio onClick={() => busca.trocarModo()}>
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
