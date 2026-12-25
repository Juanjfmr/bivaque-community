import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { lerEstados, lerMunicipiosDaUf, type MunicipioDoCatalogo } from "@/lib/dados/cidade"
import {
  Botao,
  Campo,
  CampoBusca,
  ErroDoCampo,
  Esqueleto,
  Estado,
  GrupoEscolha,
  LinhaEscolha,
  Selecao,
} from "@/src/ds"
import { nomeDoEstado, simplificar } from "@/src/entrada/cidades-conhecidas"
import { ErroDeLeitura } from "../ErroDeLeitura"

export type Municipio = MunicipioDoCatalogo & { uf: string }

const TAMANHO_DA_PAGINA = 20

export function CatalogoDeCidades({
  id,
  rotulo,
  escolhido,
  disabled,
  erro,
  termo: termoDeFora,
  escolher,
}: {
  id: string
  rotulo: string
  escolhido: Municipio | null
  disabled: boolean
  erro?: string | undefined
  /** a tela já tem um campo de busca: o texto dele filtra as cidades do estado */
  termo?: string
  escolher: (cidade: Municipio | null) => void
}) {
  const [uf, setUf] = useState(escolhido?.uf ?? "")
  const [termoDaqui, setTermo] = useState("")
  const termo = termoDeFora ?? termoDaqui
  const [limite, setLimite] = useState(TAMANHO_DA_PAGINA)
  const estados = useQuery({
    queryKey: ["entrada", "ufs"],
    queryFn: ({ signal }) => lerEstados({ signal }),
    retry: false,
  })
  const cidades = useQuery({
    queryKey: ["entrada", "municipios", uf],
    queryFn: ({ signal }) => lerMunicipiosDaUf(uf, { signal }),
    enabled: uf.length > 0,
    retry: false,
  })

  if (escolhido)
    return (
      <div className="grid gap-2 rounded-folha bg-card p-4">
        <p className="text-corpo-p text-muted-foreground">{rotulo}</p>
        <p className="text-corpo font-semibold" role="status">
          {escolhido.nome ||
            cidades.data?.find(({ ibgeCode }) => ibgeCode === escolhido.ibgeCode)?.nome ||
            "Cidade selecionada"}
        </p>
        <ErroDoCampo id={`${id}-erro`}>{erro}</ErroDoCampo>
        <Botao
          variante="texto"
          className="justify-self-start"
          disabled={disabled}
          aria-describedby={erro ? `${id}-erro` : undefined}
          onClick={() => escolher(null)}
        >
          Trocar cidade
        </Botao>
      </div>
    )

  const lista = (cidades.data ?? []).filter(
    ({ nome, ibgeCode }) => ibgeCode && simplificar(nome).includes(simplificar(termo)),
  )
  return (
    <div className="grid gap-3">
      {estados.isError ? (
        <ErroDeLeitura erro={estados.error} tentar={() => void estados.refetch()} />
      ) : estados.isPending ? (
        <Esqueleto variante="cartao" />
      ) : estados.data.length === 0 ? (
        <Estado
          tipo="vazio"
          titulo="Nenhum estado disponível"
          acao="Tentar de novo"
          onAcao={() => void estados.refetch()}
        />
      ) : (
        <Campo id={`${id}-uf`} rotulo="Estado" erro={uf ? undefined : erro}>
          <Selecao
            disabled={disabled}
            value={uf}
            onChange={(evento) => {
              setUf(evento.target.value)
              setTermo("")
              setLimite(TAMANHO_DA_PAGINA)
            }}
          >
            <option value="">Escolha o estado</option>
            {estados.data.map((sigla) => (
              <option key={sigla} value={sigla}>
                {nomeDoEstado(sigla)}
              </option>
            ))}
          </Selecao>
        </Campo>
      )}
      {uf && (
        <>
          {termoDeFora === undefined && (
            <Campo id={`${id}-busca`} rotulo={rotulo} erro={erro}>
              <CampoBusca
                disabled={disabled}
                valor={termo}
                onChange={(valor) => {
                  setTermo(valor)
                  setLimite(TAMANHO_DA_PAGINA)
                }}
                rotulo={rotulo}
                id={`${id}-busca`}
                placeholder="Busque pelo nome"
                onKeyDown={(evento) => {
                  if (evento.key === "Enter") evento.preventDefault()
                }}
              />
            </Campo>
          )}
          {cidades.isError ? (
            <ErroDeLeitura erro={cidades.error} tentar={() => void cidades.refetch()} />
          ) : cidades.isPending ? (
            <Esqueleto variante="cartao" />
          ) : lista.length === 0 ? (
            <p role="status" className="text-corpo-p text-muted-foreground">
              Nenhuma cidade encontrada. Tente outro nome ou estado.
            </p>
          ) : (
            <GrupoEscolha>
              {lista.slice(0, limite).map((cidade) => (
                <LinhaEscolha
                  key={cidade.id}
                  icone="location_on"
                  titulo={cidade.nome}
                  disabled={disabled}
                  onClick={() => escolher({ ...cidade, uf })}
                />
              ))}
            </GrupoEscolha>
          )}
          {lista.length > limite && (
            <Botao
              variante="tonal"
              disabled={disabled}
              onClick={() => setLimite(limite + TAMANHO_DA_PAGINA)}
            >
              Mostrar mais cidades
            </Botao>
          )}
        </>
      )}
    </div>
  )
}
