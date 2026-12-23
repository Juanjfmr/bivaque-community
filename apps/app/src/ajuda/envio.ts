import { useCallback, useSyncExternalStore } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  enviarPedidoDeAjuda,
  type PedidoDeAjudaParaEnviar,
  type ResultadoDoPedidoDeAjuda,
} from "@/lib/dados/ajuda"
import type { GuardaDeEnvio } from "@/src/perguntas/envio"
import { novaChaveDeAjuda } from "./chave"
import { mensagemDeFalhaDeAjuda } from "./falha"
import { apagarRascunhoDeAjuda, guardarRascunhoDeAjuda } from "./rascunho"
import type { EstadoDaSessaoNaAjuda } from "./sessao"

export type ResultadoDoEnvioDeAjuda =
  | Readonly<{ tipo: "enviado"; valor: ResultadoDoPedidoDeAjuda }>
  | Readonly<{ tipo: "ignorado" }>
  | Readonly<{ tipo: "falha"; mensagem: string }>

/**
 * Um envio por vez pela trava comum: o segundo toque é ignorado, e a mesma
 * chave reenviada para o mesmo conteúdo não abre dois chamados.
 */
export async function tentarEnviarPedidoDeAjuda(opcoes: {
  guarda: GuardaDeEnvio
  pedido: PedidoDeAjudaParaEnviar
  mensagem: (falha: unknown) => string
}): Promise<ResultadoDoEnvioDeAjuda> {
  const resultado = await opcoes.guarda.executar(() => enviarPedidoDeAjuda(opcoes.pedido))
  if (resultado.tipo === "enviado") return { tipo: "enviado", valor: resultado.valor }
  if (resultado.tipo === "ignorado") return { tipo: "ignorado" }
  return { tipo: "falha", mensagem: opcoes.mensagem(resultado.falha) }
}

/**
 * Situação do envio fora da tela: fechar a folha não cancela o pedido, e
 * reabrir enquanto ele está em curso mostra o botão ocupado até terminar.
 */
export type SituacaoDoEnvioDeAjuda = Readonly<{
  enviando: boolean
  erro: string
  exigeContato: boolean
  focoEmContato: number
  chave: string | null
  resultado: ResultadoDoPedidoDeAjuda | null
}>

const OCIOSA: SituacaoDoEnvioDeAjuda = {
  enviando: false,
  erro: "",
  exigeContato: false,
  focoEmContato: 0,
  chave: null,
  resultado: null,
}

const situacoes = new Map<string, SituacaoDoEnvioDeAjuda>()
const ouvintes = new Map<string, Set<() => void>>()

export function situacaoDoEnvioDeAjuda(chave: string): SituacaoDoEnvioDeAjuda {
  return situacoes.get(chave) ?? OCIOSA
}

function definirSituacao(chave: string, situacao: SituacaoDoEnvioDeAjuda): void {
  const vazia =
    situacao.enviando === false &&
    situacao.erro === "" &&
    !situacao.exigeContato &&
    situacao.focoEmContato === 0 &&
    situacao.chave === null &&
    situacao.resultado === null
  if (vazia) situacoes.delete(chave)
  else situacoes.set(chave, situacao)
  for (const ouvinte of [...(ouvintes.get(chave) ?? [])]) ouvinte()
}

export function assinarEnvioDeAjuda(chave: string, ouvinte: () => void): () => void {
  let conjunto = ouvintes.get(chave)
  if (conjunto === undefined) {
    conjunto = new Set()
    ouvintes.set(chave, conjunto)
  }
  conjunto.add(ouvinte)
  return () => {
    conjunto.delete(ouvinte)
    if (conjunto.size === 0) ouvintes.delete(chave)
  }
}

export function useSituacaoDoEnvioDeAjuda(chave: string): SituacaoDoEnvioDeAjuda {
  const assinar = useCallback((ouvinte: () => void) => assinarEnvioDeAjuda(chave, ouvinte), [chave])
  const ler = useCallback(() => situacaoDoEnvioDeAjuda(chave), [chave])
  return useSyncExternalStore(assinar, ler, ler)
}

/** Alterar o conteúdo limpa a mensagem de erro e a chave trocada no reenvio. */
export function limparAvisosDoEnvioDeAjuda(chave: string): void {
  const atual = situacaoDoEnvioDeAjuda(chave)
  if (atual.erro === "" && atual.chave === null) return
  definirSituacao(chave, { ...atual, erro: "", chave: null })
}

/** Marca o resultado como já visto (a folha aberta o mostrou; fechada, descarta). */
export function limparResultadoDoEnvioDeAjuda(chave: string): void {
  const atual = situacaoDoEnvioDeAjuda(chave)
  if (atual.resultado === null) return
  definirSituacao(chave, { ...atual, resultado: null })
}

/** Só para testes: esquece tudo o que foi feito nesta chave. */
export function esquecerEnvioDeAjuda(chave: string): void {
  if (situacoes.delete(chave)) {
    for (const ouvinte of [...(ouvintes.get(chave) ?? [])]) ouvinte()
  }
}

export type DadosDoEnvioDeAjuda = Readonly<{
  chave: string
  escopo: string
  estado: EstadoDaSessaoNaAjuda
  pedido: PedidoDeAjudaParaEnviar
  guarda: GuardaDeEnvio
  armazenamento: Storage | null
  aoConcluir?: (resultado: ResultadoDoPedidoDeAjuda) => void
}>

/**
 * Dispara o pedido e cuida do fim mesmo com a folha fechada: apaga o rascunho
 * enviado e avisa quem pediu (recarregar "Suas mensagens"). Na sessão
 * desconhecida, `contato-nao-permitido` reenvia uma vez sem contato com chave
 * nova; `contato-obrigatorio` revela o campo e pede foco; 401 não vira visitante.
 */
export function iniciarEnvioDeAjuda(dados: DadosDoEnvioDeAjuda): boolean {
  const atual = situacaoDoEnvioDeAjuda(dados.chave)
  if (atual.enviando || dados.guarda.ocupado()) return false
  definirSituacao(dados.chave, {
    ...atual,
    enviando: true,
    erro: "",
    focoEmContato: 0,
    chave: null,
    resultado: null,
  })
  void executarEnvioDeAjuda(dados)
  return true
}

async function executarEnvioDeAjuda(dados: DadosDoEnvioDeAjuda): Promise<void> {
  const { chave, escopo, estado, guarda, armazenamento, aoConcluir } = dados
  let pedido = dados.pedido
  let exigeContato = situacaoDoEnvioDeAjuda(chave).exigeContato
  let focoEmContato = 0
  let chaveExtra: string | null = null
  let erro = ""
  let resultado: ResultadoDoPedidoDeAjuda | null = null
  let podeRepetirSemContato = estado === "desconhecida" && pedido.contato !== undefined

  try {
    for (;;) {
      const tentativa = await guarda.executar(() => enviarPedidoDeAjuda(pedido))
      if (tentativa.tipo === "enviado") {
        resultado = tentativa.valor
        break
      }
      if (tentativa.tipo === "ignorado") {
        erro = mensagemDeFalhaDeAjuda(null)
        break
      }
      const falha = tentativa.falha
      const motivo = falha instanceof FalhaDaApi ? falha.motivoDoServidor : null
      if (motivo === "contato-nao-permitido" && podeRepetirSemContato) {
        podeRepetirSemContato = false
        chaveExtra = novaChaveDeAjuda()
        pedido = { assunto: pedido.assunto, texto: pedido.texto, chave: chaveExtra }
        guardarRascunhoDeAjuda(
          escopo,
          { assunto: pedido.assunto, texto: pedido.texto, chave: chaveExtra },
          armazenamento,
        )
        continue
      }
      if (motivo === "contato-obrigatorio") {
        exigeContato = true
        focoEmContato = 1
      }
      erro = mensagemDeFalhaDeAjuda(falha)
      break
    }
  } catch (falha) {
    erro = mensagemDeFalhaDeAjuda(falha)
  }

  if (resultado !== null) {
    apagarRascunhoDeAjuda(escopo, armazenamento, {
      assunto: pedido.assunto,
      texto: pedido.texto,
    })
    definirSituacao(chave, {
      enviando: false,
      erro: "",
      exigeContato: false,
      focoEmContato: 0,
      chave: null,
      resultado,
    })
    aoConcluir?.(resultado)
    return
  }

  const atual = situacaoDoEnvioDeAjuda(chave)
  definirSituacao(chave, {
    ...atual,
    enviando: false,
    erro,
    exigeContato,
    focoEmContato,
    chave: chaveExtra,
    resultado: null,
  })
}
