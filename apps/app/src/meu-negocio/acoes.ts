import { FalhaDaApi } from "@/lib/api/cliente"
import type { FotoDaFicha, ServicoDaFicha } from "@/lib/dados/negocios"
import type { GuardaDeEnvio } from "@/src/perguntas/envio"

/** F07 — as ações de escrita de "Meu negócio" e o texto de cada falha. */

export type AcaoDoNegocio =
  | "ficha"
  | "servico"
  | "preco"
  | "foto"
  | "legenda"
  | "ordem"
  | "remover"
  | "horario"
  | "bairros"
  | "atendimento"
  | "pagamento"
  | "ferias"
  | "hoje"
  | "telefone"
  | "alcance"

const PADRAO: Readonly<Record<AcaoDoNegocio, string>> = {
  ficha: "Não foi possível salvar a sua página. Seus dados continuam preenchidos; tente de novo.",
  servico: "Não foi possível adicionar o serviço. Seus dados continuam preenchidos; tente de novo.",
  preco: "Não foi possível mudar o preço. Tente de novo.",
  foto: "Não foi possível adicionar a foto. Escolha de novo se precisar; tente outra vez.",
  legenda: "Não foi possível salvar a legenda. Tente de novo.",
  ordem: "Não foi possível mudar a ordem. Tente de novo.",
  remover: "Não foi possível remover. Tente de novo.",
  horario: "Não foi possível salvar o horário. Seus dados continuam preenchidos; tente de novo.",
  bairros: "Não foi possível salvar os bairros. Seus dados continuam preenchidos; tente de novo.",
  atendimento:
    "Não foi possível salvar como você atende. Suas escolhas continuam marcadas; tente de novo.",
  pagamento:
    "Não foi possível salvar o pagamento. Suas escolhas continuam marcadas; tente de novo.",
  ferias: "Não foi possível mudar o aviso de férias. Tente de novo.",
  hoje: "Não foi possível mudar o aviso de hoje. Tente de novo.",
  telefone: "Não foi possível salvar o telefone. Seus dados continuam preenchidos; tente de novo.",
  alcance: "Não foi possível mudar o alcance. Tente de novo.",
}

/**
 * A frase da falha: a do servidor quando ele preparou uma, depois a régua
 * comum (sessão, limite, rede, nível 2) e, por fim, a frase da ação.
 */
export function mensagemDaFalha(falha: unknown, acao: AcaoDoNegocio): string {
  if (!(falha instanceof FalhaDaApi)) return PADRAO[acao]
  if (falha.codigo === "sem-sessao") return "Sua sessão expirou. Entre de novo para continuar."
  if (falha.codigo === "limite") return "Muitas tentativas seguidas. Espere um pouco."
  if (falha.codigo === "rede") return "Sem conexão. Confira a internet e tente de novo."
  if (falha.motivoDoServidor === "nivel-dois-necessario") {
    return "Esta ação pede a verificação de documento. Confirme seu e-mail funcional ou envie um documento."
  }
  if (falha.mensagem !== null) return falha.mensagem
  if (falha.codigo === "nao-encontrado") {
    return "Não encontramos a sua página de negócio. Atualize a tela e tente de novo."
  }
  if (falha.codigo === "indisponivel" && falha.status === 503) {
    return "O serviço está indisponível agora. Tente de novo em instantes."
  }
  return PADRAO[acao]
}

export type ResultadoDeAcao<T> =
  | Readonly<{ tipo: "enviado"; valor: T }>
  | Readonly<{ tipo: "ignorado" }>
  | Readonly<{ tipo: "falha"; mensagem: string; falha: unknown }>

/**
 * Uma escrita por vez: o segundo toque enquanto o primeiro está em curso é
 * ignorado (mesmo que a tela remonte), e a falha só devolve o texto.
 */
export async function executarComGuarda<T>(
  guarda: GuardaDeEnvio,
  acao: AcaoDoNegocio,
  fazer: () => Promise<T>,
): Promise<ResultadoDeAcao<T>> {
  const resultado = await guarda.executar(fazer)
  if (resultado.tipo === "enviado") return { tipo: "enviado", valor: resultado.valor }
  if (resultado.tipo === "ignorado") return { tipo: "ignorado" }
  return { tipo: "falha", mensagem: mensagemDaFalha(resultado.falha, acao), falha: resultado.falha }
}

/**
 * Reler a ficha no erro de imagem vencida: a primeira falha relê uma vez; as
 * seguintes da mesma tela não entram em ciclo.
 */
export function criarReleituraUnica(reler: () => void): () => void {
  let jaReleu = false
  return () => {
    if (jaReleu) return
    jaReleu = true
    reler()
  }
}

/** Consulta sem dados e sem rede (pausada ou falha de rede): a tela diz sem conexão. */
export function semRedeNaConsulta(consulta: {
  fetchStatus: string
  data: unknown
  isError: boolean
  error: unknown
}): boolean {
  if (consulta.data !== undefined) return false
  if (consulta.isError) {
    return consulta.error instanceof FalhaDaApi && consulta.error.codigo === "rede"
  }
  return consulta.fetchStatus === "paused"
}

/**
 * Depois de uma falha de rede ao criar, a ficha relida mostra se o servidor
 * gravou antes da resposta se perder: o item novo com os mesmos dados é o
 * criado, e a tela não oferece criar de novo.
 */
export function servicoCriadoNaRecarga(
  antes: readonly ServicoDaFicha[],
  depois: readonly ServicoDaFicha[],
  enviado: Readonly<{ titulo: string; descricao: string; precoCentavos: number | null }>,
): ServicoDaFicha | undefined {
  const idsAntes = new Set(antes.map((servico) => servico.id))
  return depois.find(
    (servico) =>
      !idsAntes.has(servico.id) &&
      servico.titulo === enviado.titulo &&
      (servico.descricao ?? "") === enviado.descricao &&
      (servico.precoCentavos ?? null) === enviado.precoCentavos,
  )
}

export function fotoCriadaNaRecarga(
  antes: readonly FotoDaFicha[],
  depois: readonly FotoDaFicha[],
  legenda: string,
): FotoDaFicha | undefined {
  const idsAntes = new Set(antes.map((foto) => foto.id))
  const limpa = legenda.trim()
  return depois.find((foto) => !idsAntes.has(foto.id) && (foto.legenda ?? "") === limpa)
}
