import { useEffect, useRef, useState } from "react"
import {
  type AcaoDoNegocio,
  executarComGuarda,
  type ResultadoDeAcao,
} from "@/src/meu-negocio/acoes"
import { acompanharEnvio, enviandoNaChave, marcarEnvio } from "@/src/meu-negocio/envio"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"

export type ErroNoItem = Readonly<{ id: string; mensagem: string }>

/**
 * Uma escrita por vez por chave: o toque repetido é ignorado, o erro fica
 * anunciado e a tela só limpa campos quando o servidor confirmou. O "enviando"
 * vive fora da instância: remontar a parte durante o envio continua mostrando
 * o progresso, e a falha de um item fica no item (não no formulário de adicionar).
 */
export function useEnvio(chave: string) {
  const guarda = useRef(criarGuardaDeEnvio(chave)).current
  const [enviando, setEnviando] = useState(() => enviandoNaChave(chave))
  const [erro, setErroState] = useState("")
  const [erroNoItem, setErroNoItem] = useState<ErroNoItem | null>(null)
  const [tentou, setTentou] = useState(false)

  useEffect(() => {
    setEnviando(enviandoNaChave(chave))
    return acompanharEnvio(chave, () => setEnviando(enviandoNaChave(chave)))
  }, [chave])

  const setErro = (texto: string) => {
    setErroState(texto)
    setErroNoItem(null)
  }

  const limparErros = () => {
    setErroState("")
    setErroNoItem(null)
  }

  const executar = async <T>(
    acao: AcaoDoNegocio,
    fazer: () => Promise<T>,
    alvo?: string,
  ): Promise<ResultadoDeAcao<T>> => {
    if (enviandoNaChave(chave)) return { tipo: "ignorado" }
    limparErros()
    marcarEnvio(chave, true)
    setEnviando(true)
    try {
      const resultado = await executarComGuarda(guarda, acao, fazer)
      if (resultado.tipo === "falha") {
        if (alvo === undefined) setErroState(resultado.mensagem)
        else setErroNoItem({ id: alvo, mensagem: resultado.mensagem })
      }
      return resultado
    } finally {
      marcarEnvio(chave, false)
      setEnviando(false)
    }
  }

  return {
    enviando,
    erro,
    erroNoItem,
    tentou,
    setTentou,
    setErro,
    setErroNoItem,
    executar,
  }
}

/** Chave estável da trava: conta + tela + parte. */
export function chaveDaParte(escopo: string, parte: string): string {
  return chaveDeEnvio(escopo, "meu-negocio", parte)
}
