import { useEffect, useState } from "react"
import { Botao, Campo, Entrada, Esqueleto, Icon, Selecao } from "@/src/ds"
import { carregarBairros, vilaDaCidade } from "@/src/entrada/bairros"
import { ufDoCodigo } from "@/src/entrada/cidades-conhecidas"
import type { useBairroDoPerfil } from "@/src/voce/consulta"
import { CampoCep } from "./CampoCep"

const ID = "perfil-bairro"
/** Nunca é nome de bairro: abre o campo para escrever. */
const OUTRO = "\u0000outro"
const AJUDA = "Só você vê. O app usa para mostrar primeiro o que está perto."

/** As opções da lista, sem repetir; o bairro gravado entra mesmo fora do catálogo. */
export function opcoesDeBairro(
  bairros: readonly string[],
  vila: string | null,
  valor: string,
): readonly string[] {
  return [...new Set([...(vila === null ? [] : [vila]), valor, ...bairros])].filter(
    (nome) => nome !== "",
  )
}

/** O nome como a lista da cidade escreve; fora dela, como veio. */
export function bairroDaLista(bairros: readonly string[], nome: string): string {
  const igual = (valor: string) => valor.localeCompare(nome, "pt-BR", { sensitivity: "base" }) === 0
  return bairros.find(igual) ?? nome
}

/** O bairro do perfil: ver, trocar pela lista da cidade, achar pelo CEP, escrever outro ou apagar. */
export function CampoDoBairro({
  consulta,
  valor,
  erro,
  disabled,
  alterar,
}: {
  consulta: ReturnType<typeof useBairroDoPerfil>
  valor: string
  erro: string | undefined
  disabled: boolean
  alterar: (bairro: string) => void
}) {
  const cidade = consulta.data?.cidadeIbge ?? null
  const [bairros, setBairros] = useState<readonly string[]>([])
  const [escrevendo, setEscrevendo] = useState(false)
  const [peloCep, setPeloCep] = useState<"nao" | "buscando" | "achado">("nao")

  // Sem a lista, a pessoa ainda escreve o bairro.
  useEffect(() => {
    if (cidade === null) return
    let ativo = true
    carregarBairros(ufDoCodigo(cidade), cidade).then(
      (nomes) => {
        if (ativo) setBairros(nomes)
      },
      () => {},
    )
    return () => {
      ativo = false
    }
  }, [cidade])

  if (consulta.data === undefined) {
    if (!consulta.isError && consulta.fetchStatus !== "paused") {
      return <Esqueleto variante="linha" />
    }
    return (
      <div role="alert" className="grid justify-items-start gap-1">
        <p className="text-corpo-p text-fechado">
          Não foi possível carregar seu bairro. O resto do perfil pode ser salvo.
        </p>
        <Botao variante="texto" tamanho="p" onClick={() => void consulta.refetch()}>
          Tentar de novo
        </Botao>
      </div>
    )
  }

  const vila = cidade === null ? null : vilaDaCidade(cidade)
  const comLista = bairros.length > 0
  if (peloCep === "buscando") {
    return (
      <CampoCep
        id={ID}
        onSemCep={() => setPeloCep("nao")}
        onAchou={(nome) => {
          alterar(bairroDaLista(bairros, nome))
          setEscrevendo(false)
          setPeloCep("achado")
        }}
      />
    )
  }
  const mudar = (bairro: string) => {
    setPeloCep("nao")
    alterar(bairro)
  }
  const achado = peloCep === "achado" && valor !== ""
  const preencherPeloCep = (
    <div className="flex flex-wrap items-center gap-2">
      {achado && (
        <p role="status" className="flex items-center gap-1 text-corpo-p text-ok">
          <Icon name="check_circle" fill /> Achado pelo CEP
        </p>
      )}
      <Botao
        variante="texto"
        tamanho="p"
        disabled={disabled}
        onClick={() => setPeloCep("buscando")}
      >
        {achado ? "Outro CEP" : "Preencher pelo CEP"}
      </Botao>
    </div>
  )
  if (comLista && !escrevendo) {
    return (
      <div className="grid justify-items-start gap-1">
        <Campo
          id={ID}
          rotulo={vila === null ? "Bairro" : "Vila ou bairro"}
          opcional
          ajuda={AJUDA}
          erro={erro}
          className="w-full gap-2"
        >
          <Selecao
            id={ID}
            value={valor}
            disabled={disabled}
            onChange={(evento) => {
              if (evento.target.value === OUTRO) {
                mudar("")
                setEscrevendo(true)
              } else mudar(evento.target.value)
            }}
          >
            <option value="">Ainda não sei</option>
            {opcoesDeBairro(bairros, vila, valor).map((nome) => (
              <option key={nome} value={nome}>
                {nome}
              </option>
            ))}
            <option value={OUTRO}>Outro bairro</option>
          </Selecao>
        </Campo>
        {preencherPeloCep}
      </div>
    )
  }
  return (
    <div className="grid justify-items-start gap-1">
      <Campo id={ID} rotulo="Bairro" opcional ajuda={AJUDA} erro={erro} className="w-full gap-2">
        <Entrada
          id={ID}
          name="bairro"
          value={valor}
          maxLength={80}
          autoComplete="off"
          disabled={disabled}
          onChange={(evento) => mudar(evento.target.value)}
        />
      </Campo>
      {preencherPeloCep}
      {comLista && (
        <Botao
          variante="texto"
          tamanho="p"
          disabled={disabled}
          onClick={() => {
            // O texto pela metade não vira opção da lista.
            mudar("")
            setEscrevendo(false)
          }}
        >
          Escolher da lista
        </Botao>
      )}
    </div>
  )
}
