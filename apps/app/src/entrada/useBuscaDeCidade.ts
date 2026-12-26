import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { lerMunicipiosDaUf, type MunicipioDoCatalogo } from "@/lib/dados/cidade"
import { acharCidades, carregarCidadesDoBrasil } from "./cidades"
import { type CidadeConhecida, CONHECIDAS, simplificar } from "./cidades-conhecidas"
import { mensagemDaFalha } from "./respostas"

/** Escolher uma cidade escrevendo o nome: serve à entrada, à consulta e à mudança. */
export function useBuscaDeCidade({
  escolher,
  parado: paradoDeFora = false,
}: {
  escolher: (cidade: MunicipioDoCatalogo & { uf: string }) => void
  parado?: boolean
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
  const parado = paradoDeFora || abrindo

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

  /** O nome vira o município do catálogo: o id e o código IBGE são os do servidor. */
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

  return {
    texto,
    digitado,
    porEstado,
    buscando,
    achadas,
    parado,
    falha,
    abrir,
    escrever: (valor: string) => {
      setTexto(valor)
      setFalha("")
    },
    trocarModo: () => setPorEstado(!porEstado),
  }
}
