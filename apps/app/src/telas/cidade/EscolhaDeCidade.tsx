import { Botao, CampoBusca, ErroDoCampo, GrupoEscolha, LinhaEscolha } from "@/src/ds"
import { useBuscaDeCidade } from "@/src/entrada/useBuscaDeCidade"
import { CatalogoDeCidades, type Municipio } from "@/src/telas/entrada/CatalogoDeCidades"

/** Achar uma cidade pelo nome ou pelo estado. */
export function EscolhaDeCidade({
  id,
  erro = "",
  disabled = false,
  escolher,
}: {
  id: string
  erro?: string
  disabled?: boolean
  escolher: (cidade: Municipio) => void
}) {
  const busca = useBuscaDeCidade({ escolher, parado: disabled })
  return (
    <div className="grid gap-3">
      <CampoBusca
        id={id}
        valor={busca.texto}
        onChange={busca.escrever}
        placeholder="Escreva a cidade"
        rotulo="Escreva a cidade"
        disabled={disabled}
        onKeyDown={(evento) => {
          if (evento.key !== "Enter") return
          evento.preventDefault()
          const primeira = busca.achadas[0]
          if (primeira !== undefined) void busca.abrir(primeira)
        }}
      />
      <ErroDoCampo>{busca.falha || erro}</ErroDoCampo>
      {busca.porEstado ? (
        <CatalogoDeCidades
          id={`${id}-estado`}
          rotulo="Cidade"
          escolhido={null}
          termo={busca.digitado}
          disabled={busca.parado}
          escolher={(cidade) => cidade && escolher(cidade)}
        />
      ) : busca.achadas.length > 0 ? (
        <GrupoEscolha>
          {busca.achadas.map((cidade) => (
            <LinhaEscolha
              key={cidade.nome + cidade.uf}
              icone="location_on"
              titulo={`${cidade.nome}, ${cidade.uf}`}
              disabled={busca.parado}
              onClick={() => void busca.abrir(cidade)}
            />
          ))}
        </GrupoEscolha>
      ) : (
        busca.buscando && (
          <p role="status" className="px-1 text-corpo text-muted-foreground">
            Escolha o estado para achar “{busca.digitado}”.
          </p>
        )
      )}
      <Botao variante="texto" className="justify-self-start" onClick={busca.trocarModo}>
        {busca.porEstado ? "Voltar para a busca" : "Escolher pelo estado"}
      </Botao>
    </div>
  )
}
