import { excluirRascunho, guardarRascunho, lerRascunho } from "@/src/criar/rascunho"
import { ATALHOS } from "@/src/inicio/atalhos"
import { montarEscolhaDaCidade } from "./cidade-canonica-regras"
import type { Progresso } from "./estrutura/fluxo"

/**
 * O que a pessoa responde antes de criar a conta (F01 R10): a cidade, o que ela
 * precisa, o bairro ou a mudança e como vai participar.
 *
 * Fica só nesta aba (`sessionStorage`), para sobreviver à ida ao Google, e some
 * quando a entrada termina, quando a pessoa sai da conta ou quando outra conta
 * entra. CPF, e-mail, código e Chave Familiar nunca passam por aqui: a forma é
 * fechada e `lerRascunho` descarta qualquer outra chave.
 */

const CHAVE = "bivaque:entrada-respostas"

export type ViaEscolhida = "" | "cpf" | "militar" | "familiar"

const VAZIAS = {
  /** id de um atalho, ou `texto:` com o que a pessoa escreveu */
  precisa: "",
  cidade: "",
  uf: "",
  cidadeIbge: "",
  /** opcional: vazio é "Prefiro não dizer" */
  bairro: "",
  momento: "",
  dataChegada: "",
  dataSaida: "",
  destinoIbge: "",
  via: "",
  /** a conta que recebeu estas respostas; vazio enquanto não há conta */
  escopo: "",
}

export type RespostasIniciais = typeof VAZIAS

export function lerRespostas(): RespostasIniciais {
  return lerRascunho(CHAVE, VAZIAS)
}

export function guardarRespostas(mudancas: Partial<RespostasIniciais>): RespostasIniciais {
  const novas = { ...lerRespostas(), ...mudancas }
  guardarRascunho(CHAVE, novas)
  return novas
}

export function esquecerRespostas(): void {
  excluirRascunho(CHAVE)
}

/** Respostas que esta conta ainda não levou para o rascunho do servidor. */
export function respostasPendentes(): RespostasIniciais | null {
  const respostas = lerRespostas()
  const respondeu = respostas.cidadeIbge !== "" || respostas.via !== ""
  return respostas.escopo === "" && respondeu ? respostas : null
}

/**
 * O que as respostas mudam no rascunho do servidor. Só escolhas: o vínculo, o
 * aceite e o passo em que a pessoa está continuam decididos pelo servidor. No
 * convite a cidade vem de quem convidou, então a resposta não é levada.
 */
export function mudancasDasRespostas(respostas: RespostasIniciais): Partial<Progresso> {
  if (respostas.via === "familiar") return { etapa: "vinculo", convite: true }
  const via: Partial<Progresso> =
    respostas.via === "" ? {} : { etapa: "vinculo" as const, convite: false }
  if (respostas.cidadeIbge === "") return via
  const escolha = montarEscolhaDaCidade({
    uf: null,
    cidadeIbge: respostas.cidadeIbge,
    cidadeNome: respostas.cidade,
    momento: respostas.momento,
    dataChegada: respostas.dataChegada,
    dataSaida: respostas.dataSaida,
    destinoIbge: respostas.destinoIbge,
  })
  return {
    ...via,
    ...(escolha.ok
      ? {
          ...escolha.mudancas,
          bairro: respostas.momento === "morando" && respostas.bairro ? respostas.bairro : null,
        }
      : { cidade: respostas.cidade, cidadeIbge: respostas.cidadeIbge }),
  }
}

const TEXTO = "texto:"

export function precisaDeTexto(texto: string): string {
  return TEXTO + texto.trim().slice(0, 60)
}

export function nomeDoPedido(precisa: string): string {
  if (precisa.startsWith(TEXTO)) return precisa.slice(TEXTO.length)
  return ATALHOS.find(({ id }) => id === precisa)?.rotulo ?? ""
}

/** Onde o app abre para quem disse o que precisa; `null` para quem só quer olhar. */
export function destinoDoPedido(precisa: string): string | null {
  if (precisa.startsWith(TEXTO)) {
    const termo = precisa.slice(TEXTO.length)
    return termo === "" ? null : `/busca?q=${encodeURIComponent(termo)}`
  }
  return ATALHOS.find(({ id }) => id === precisa)?.destino ?? null
}

/** O destino do pedido desta conta. Consome as respostas: a entrada terminou. */
export function encerrarRespostas(escopo: string): string | null {
  const respostas = lerRespostas()
  esquecerRespostas()
  if (respostas.escopo !== "" && respostas.escopo !== escopo) return null
  return destinoDoPedido(respostas.precisa)
}
