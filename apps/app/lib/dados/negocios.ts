import { type HorarioSemanal, lerHorarioSemanal } from "@bivaque/contracts/horario"
import { enviar, enviarFormulario, FalhaDaApi, ler } from "../api/cliente"
import { type VinculoComAVila, vilaDe } from "./vila"

/** A pausa que vale hoje, já conferida pelo servidor: aviso vencido não chega aqui. */
export type Pausa = Readonly<{
  hoje: boolean
  /** Dia da volta das férias (AAAA-MM-DD); `null` sem férias em curso. */
  voltaEm: string | null
}>
/** O bairro só vem quando a família autorizou e ele é civil. */
export type NotaDaLista = Readonly<{ texto: string; bairro: string | null }>
/** O horário lido no servidor, no fuso da cidade (`situacaoDoHorario` do domínio). */
export type SituacaoDoHorario = Readonly<{
  quando: readonly string[]
  tom: "ok" | "fim" | "fe"
  detalhe: string
  /** As horas de amanhã; `null` quando não abre. */
  amanha: string | null
}>
export type ResumoDoNegocio = Readonly<{
  id: string
  nome: string
  categoria: string
  categoriaNome: string
  descricao: string | null
  reivindicado: boolean
  salvo?: boolean
  indicacoes: number
  /** Do bairro de quem lê ao bairro atendido mais próximo, em linha reta; só quando dá. */
  distanciaKm?: number
  /** No momento da leitura; ausente quando o dono não informou os dias e as horas. */
  agora?: SituacaoDoHorario
  /** Primeira foto do negócio, com URL assinada curta; só a lista manda. */
  foto?: string
  /** Só vem quando há aviso em curso. */
  pausa?: Pausa
  /** Uma nota de quem indicou; só a lista manda, e sem dizer quem escreveu. */
  nota?: NotaDaLista
  /** O que os filtros e a ordem da lista usam; servidor antigo não manda. */
  bairros?: readonly string[]
  modos?: readonly string[]
  aceitaCartao?: boolean
  totalFotos?: number
  /** Até três fotos, com URL assinada curta, para a linha da lista. */
  fotosDaLinha?: readonly string[]
  /** Há celular público; o número só vem na página do negócio. */
  temWhatsApp?: boolean
  /** Nota da ordem "Mais completos", calculada no servidor. */
  completo?: number
  /** Só vem para quem tem a vila como bairro no perfil (decisão 0005). */
  vila?: VinculoComAVila
}>
export type Negocio = ResumoDoNegocio &
  Readonly<{
    cidade: string
    salvo: boolean
    instagram: string | null
    linkExterno: string | null
    telefone: string | null
    telefoneSecundario: string | null
    podePedir: boolean
    servicos: readonly ServicoDaFicha[]
    /** Horário de atendimento em texto livre (até 240 caracteres); `null` = não informado. */
    horario: string | null
    /** Bairros que o negócio atende, já normalizados pelo banco. */
    bairros: readonly string[]
    /** Códigos de como atende e do que aceita de pagamento (`src/negocios/atendimento`). */
    modos: readonly string[]
    pagamentos: readonly string[]
    /** As fotos do trabalho, na ordem da ficha, com URL assinada curta. */
    fotos: readonly Readonly<{ url: string; descricao: string | null }>[]
  }>
export type ListaDeNegocios = Readonly<{
  negocios: readonly ResumoDoNegocio[]
  categorias: readonly Readonly<{ id: string; nome: string }>[]
  cidade: string
  proximo: string | null
  /** Quantos negócios do recorte (cidade e categoria) têm foto. */
  comFotos: number
}>
export type SituacaoDoPedido = "open" | "in_conversation" | "closed" | "cancelled"
/** De que lado a pessoa está no pedido: quem pediu, ou quem recebeu. */
export type LadoDoPedido = "solicitante" | "dono"
export type PedidoDeServico = Readonly<{
  id: string
  negocioId: string
  negocioNome: string
  categoriaNome: string
  descricao: string
  quando: string | null
  situacao: SituacaoDoPedido
  /** O bairro que o prestador vê (derivado do CEP); `null` no pedido sem CEP. */
  bairro: string | null
  /** Distância em metros do ponto de vista de quem lê; `null` sem origem. */
  distanciaMetros: number | null
  criadoEm: string
  atualizadoEm: string
  conversaId: string | null
  lado: LadoDoPedido
}>
export type ListaDePedidos = Readonly<{
  pedidos: readonly PedidoDeServico[]
  proximo: string | null
}>
export type DadosDoPedido = Readonly<{
  descricao: string
  quando: string
  chave: string
  /** CEP opcional, já em dígitos ou vazio — o servidor normaliza. */
  cep: string
}>

/** Um serviço do catálogo da ficha, como o app o edita. */
export type ServicoDaFicha = Readonly<{
  id: string
  titulo: string
  descricao: string | null
  /** Preço de referência em centavos; `null` é "sob consulta", nunca zero. */
  precoCentavos: number | null
}>
export type FotoDaFicha = Readonly<{ id: string; url: string; legenda: string | null }>
/** A ficha do PRÓPRIO negócio (Meu negócio). `null` = ainda não criada. */
export type MinhaFicha = Readonly<{
  id: string
  nome: string
  categoria: string
  categoriaNome: string
  descricao: string | null
  servicos: readonly ServicoDaFicha[]
  fotos: readonly FotoDaFicha[]
  horario: string | null
  semana?: HorarioSemanal | null
  bairros: readonly string[]
  modos: readonly string[]
  pagamentos: readonly string[]
  pausa: Pausa | null
}>
export type AtendimentoDaFicha = Pick<MinhaFicha, "modos" | "pagamentos" | "pausa">
/** Uma informação por envio, como a rota pede. */
export type MudancaDeAtendimento =
  | Readonly<{ hojeNaoAtendo: boolean }>
  | Readonly<{ voltaEm: string | null }>
  | Readonly<{ modos: readonly string[] }>
  | Readonly<{ pagamentos: readonly string[] }>
export type DetalhesDaFicha = Readonly<{
  horario: string | null
  semana?: HorarioSemanal | null
  bairros: readonly string[]
}>
/** Uma nota datada da vizinhança. Não há autor: nem o id, nem o nome. */
export type NotaDaVizinhanca = Readonly<{
  id: string
  texto: string
  criadaEm: string
  /** A nota é de quem lê; só ela pode ser apagada. */
  minha: boolean
}>
export type ListaDeNotas = Readonly<{
  notas: readonly NotaDaVizinhanca[]
  proximo: string | null
}>
export type DadosDaFicha = Readonly<{ nome: string; categoria: string; descricao: string }>

type Corpo = Record<string, unknown>

function foraDoContrato(): never {
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}
function registro(valor: unknown): Corpo {
  if (valor === null || typeof valor !== "object" || Array.isArray(valor)) foraDoContrato()
  return valor as Corpo
}
function texto(corpo: Corpo, chave: string): string {
  const valor = corpo[chave]
  if (typeof valor !== "string" || valor.trim() === "") foraDoContrato()
  return valor
}
function opcional(corpo: Corpo, chave: string): string | null {
  const valor = corpo[chave]
  if (valor === null) return null
  if (typeof valor !== "string") foraDoContrato()
  return valor
}
function lista(corpo: Corpo, chave: string): unknown[] {
  const valor = corpo[chave]
  if (!Array.isArray(valor)) foraDoContrato()
  return valor
}
/** Número opcional do contrato: `null` é ausência, nunca zero. */
function numeroOpcional(corpo: Corpo, chave: string): number | null {
  const valor = corpo[chave]
  if (valor === null) return null
  if (typeof valor !== "number") foraDoContrato()
  return valor
}
/** Lista de códigos que servidor antigo ainda não manda: ausente é vazia. */
function codigos(corpo: Corpo, chave: string): readonly string[] {
  const valor = corpo[chave]
  return Array.isArray(valor)
    ? valor.filter((item): item is string => typeof item === "string")
    : []
}
function pausaDe(valor: unknown): Pausa | null {
  if (valor === null || valor === undefined) return null
  const corpo = registro(valor)
  const volta = corpo["voltaEm"]
  const hoje = corpo["hoje"] === true
  const voltaEm = typeof volta === "string" && /^\d{4}-\d{2}-\d{2}$/.test(volta) ? volta : null
  return hoje || voltaEm !== null ? { hoje, voltaEm } : null
}
function notaDaListaDe(valor: unknown): NotaDaLista | null {
  if (valor === null || valor === undefined) return null
  const corpo = registro(valor)
  return { texto: texto(corpo, "texto"), bairro: opcional(corpo, "bairro") }
}
function atendimentoDaFichaDe(corpo: Corpo): AtendimentoDaFicha {
  return {
    modos: codigos(corpo, "modos"),
    pagamentos: codigos(corpo, "pagamentos"),
    pausa: pausaDe(corpo["pausa"]),
  }
}
/** Só enfeita a linha e alimenta o filtro: ausente ou torto, o negócio aparece sem horário. */
function agoraDe(valor: unknown): { agora?: SituacaoDoHorario } {
  if (valor === null || typeof valor !== "object" || Array.isArray(valor)) return {}
  const corpo = valor as Corpo
  const { tom, detalhe, amanha } = corpo
  if ((tom !== "ok" && tom !== "fim" && tom !== "fe") || typeof detalhe !== "string") return {}
  return {
    agora: {
      quando: codigos(corpo, "quando"),
      tom,
      detalhe,
      amanha: typeof amanha === "string" ? amanha : null,
    },
  }
}
function resumo(valor: unknown): ResumoDoNegocio {
  const corpo = registro(valor)
  const pausa = pausaDe(corpo["pausa"])
  const nota = notaDaListaDe(corpo["nota"])
  if (
    typeof corpo["reivindicado"] !== "boolean" ||
    typeof corpo["indicacoes"] !== "number" ||
    !Number.isInteger(corpo["indicacoes"]) ||
    corpo["indicacoes"] < 0
  )
    foraDoContrato()
  return {
    reivindicado: corpo["reivindicado"],
    indicacoes: corpo["indicacoes"],
    ...(typeof corpo["salvo"] === "boolean" ? { salvo: corpo["salvo"] } : {}),
    ...(typeof corpo["foto"] === "string" && corpo["foto"] !== "" ? { foto: corpo["foto"] } : {}),
    ...(pausa === null ? {} : { pausa }),
    ...(nota === null ? {} : { nota }),
    ...(Array.isArray(corpo["bairros"]) ? { bairros: codigos(corpo, "bairros") } : {}),
    ...(Array.isArray(corpo["modos"]) ? { modos: codigos(corpo, "modos") } : {}),
    ...(typeof corpo["aceitaCartao"] === "boolean" ? { aceitaCartao: corpo["aceitaCartao"] } : {}),
    ...(typeof corpo["totalFotos"] === "number" ? { totalFotos: corpo["totalFotos"] } : {}),
    ...(typeof corpo["temWhatsApp"] === "boolean" ? { temWhatsApp: corpo["temWhatsApp"] } : {}),
    ...(typeof corpo["completo"] === "number" ? { completo: corpo["completo"] } : {}),
    ...vilaDe(corpo["vila"]),
    ...(typeof corpo["distanciaKm"] === "number" ? { distanciaKm: corpo["distanciaKm"] } : {}),
    id: texto(corpo, "id"),
    nome: texto(corpo, "nome"),
    categoria: texto(corpo, "categoria"),
    categoriaNome: texto(corpo, "categoriaNome"),
    descricao: opcional(corpo, "descricao"),
    ...agoraDe(corpo["agora"]),
  }
}
export function pedidoDe(valor: unknown): PedidoDeServico {
  const corpo = registro(valor)
  const situacao = corpo["situacao"]
  if (
    situacao !== "open" &&
    situacao !== "in_conversation" &&
    situacao !== "closed" &&
    situacao !== "cancelled"
  )
    foraDoContrato()
  const lado = corpo["lado"]
  if (lado !== "solicitante" && lado !== "dono") foraDoContrato()
  return {
    id: texto(corpo, "id"),
    negocioId: texto(corpo, "negocioId"),
    negocioNome: texto(corpo, "negocioNome"),
    categoriaNome: texto(corpo, "categoriaNome"),
    descricao: texto(corpo, "descricao"),
    quando: opcional(corpo, "quando"),
    situacao,
    bairro: opcional(corpo, "bairro"),
    distanciaMetros: numeroOpcional(corpo, "distanciaMetros"),
    criadoEm: texto(corpo, "criadoEm"),
    atualizadoEm: texto(corpo, "atualizadoEm"),
    conversaId: opcional(corpo, "conversaId"),
    lado,
  }
}
function servicoDe(valor: unknown): ServicoDaFicha {
  const corpo = registro(valor)
  const preco = numeroOpcional(corpo, "precoCentavos")
  if (preco !== null && (!Number.isInteger(preco) || preco < 0)) foraDoContrato()
  return {
    id: texto(corpo, "id"),
    titulo: texto(corpo, "titulo"),
    descricao: opcional(corpo, "descricao"),
    precoCentavos: preco,
  }
}
function bairrosDe(corpo: Corpo): readonly string[] {
  return lista(corpo, "bairros").map((valor) => {
    if (typeof valor !== "string" || valor.trim() === "") foraDoContrato()
    return valor
  })
}
function detalhesDe(valor: unknown): DetalhesDaFicha {
  const corpo = registro(valor)
  return {
    horario: opcional(corpo, "horario"),
    ...("semana" in corpo ? { semana: lerHorarioSemanal(corpo["semana"]) ?? null } : {}),
    bairros: bairrosDe(corpo),
  }
}
function notaDe(valor: unknown): NotaDaVizinhanca {
  const corpo = registro(valor)
  if (typeof corpo["minha"] !== "boolean") foraDoContrato()
  return {
    id: texto(corpo, "id"),
    texto: texto(corpo, "texto"),
    criadaEm: texto(corpo, "criadaEm"),
    minha: corpo["minha"],
  }
}
function fotoDe(valor: unknown): FotoDaFicha {
  const corpo = registro(valor)
  return { id: texto(corpo, "id"), url: texto(corpo, "url"), legenda: opcional(corpo, "legenda") }
}
function minhaFichaDe(valor: unknown): MinhaFicha {
  const corpo = registro(valor)
  return {
    id: texto(corpo, "id"),
    nome: texto(corpo, "nome"),
    categoria: texto(corpo, "categoria"),
    categoriaNome: texto(corpo, "categoriaNome"),
    descricao: opcional(corpo, "descricao"),
    servicos: lista(corpo, "servicos").map(servicoDe),
    fotos: lista(corpo, "fotos").map(fotoDe),
    horario: opcional(corpo, "horario"),
    // sem isto, salvar só o texto apagaria os dias e as horas
    semana: lerHorarioSemanal(corpo["semana"]) ?? null,
    bairros: bairrosDe(corpo),
    ...atendimentoDaFichaDe(corpo),
  }
}
function servicosDe(corpo: Corpo): readonly ServicoDaFicha[] {
  return lista(corpo, "servicos").map(servicoDe)
}
function fotosDe(corpo: Corpo): readonly FotoDaFicha[] {
  return lista(corpo, "fotos").map(fotoDe)
}

export async function lerNegocios(
  opcoes: {
    signal?: AbortSignal
    categoria?: string
    depois?: string
    lote?: boolean
    /** Só os que a própria pessoa guardou; a resposta traz `salvo`. */
    salvos?: boolean
  } = {},
): Promise<ListaDeNegocios> {
  const busca = new URLSearchParams()
  if (opcoes.lote) busca.set("lote", "1")
  if (opcoes.salvos) busca.set("salvos", "1")
  if (opcoes.categoria) busca.set("categoria", opcoes.categoria)
  if (opcoes.depois) busca.set("depois", opcoes.depois)
  const corpo = await ler(`/api/app/negocios${busca.size === 0 ? "" : `?${busca}`}`, opcoes)
  return {
    negocios: lista(corpo, "negocios").map((valor) => {
      const fotosDaLinha = codigos(registro(valor), "fotos")
      return { ...resumo(valor), ...(fotosDaLinha.length > 0 ? { fotosDaLinha } : {}) }
    }),
    categorias: lista(corpo, "categorias").map((valor) => {
      const categoria = registro(valor)
      return { id: texto(categoria, "id"), nome: texto(categoria, "nome") }
    }),
    cidade: texto(corpo, "cidade"),
    proximo: opcional(corpo, "proximo"),
    comFotos: typeof corpo["comFotos"] === "number" ? corpo["comFotos"] : 0,
  }
}

export async function buscarNegocio(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<Negocio> {
  const corpo = registro(
    (await ler(`/api/app/negocios/${encodeURIComponent(id)}`, opcoes))["negocio"],
  )
  if (typeof corpo["podePedir"] !== "boolean" || typeof corpo["salvo"] !== "boolean")
    foraDoContrato()
  return {
    ...resumo(corpo),
    cidade: texto(corpo, "cidade"),
    salvo: corpo["salvo"],
    instagram: opcional(corpo, "instagram"),
    linkExterno: opcional(corpo, "linkExterno"),
    telefone: opcional(corpo, "telefone"),
    telefoneSecundario: opcional(corpo, "telefoneSecundario"),
    podePedir: corpo["podePedir"],
    fotos: lista(corpo, "fotos").map((valor) => {
      const foto = registro(valor)
      return { url: texto(foto, "url"), descricao: opcional(foto, "descricao") }
    }),
    servicos: lista(corpo, "servicos").map(servicoDe),
    horario: opcional(corpo, "horario"),
    bairros: bairrosDe(corpo),
    modos: codigos(corpo, "modos"),
    pagamentos: codigos(corpo, "pagamentos"),
  }
}

export async function mudarSalvo(id: string, salvar: boolean): Promise<boolean> {
  const corpo = await enviar(
    salvar ? "POST" : "DELETE",
    `/api/app/negocios/${encodeURIComponent(id)}/salvo`,
  )
  if (corpo["salvo"] !== salvar) foraDoContrato()
  return salvar
}

export async function solicitarReivindicacao(
  id: string,
  dados: Readonly<{ tipo: "assumir" | "remover"; contato: string; mensagem: string }>,
): Promise<void> {
  await enviar("POST", `/api/app/negocios/${encodeURIComponent(id)}/reivindicacao`, dados)
}

export async function criarPedido(
  id: string,
  dados: DadosDoPedido,
  opcoes: { signal?: AbortSignal } = {},
): Promise<PedidoDeServico> {
  const corpo = await enviar(
    "POST",
    `/api/app/negocios/${encodeURIComponent(id)}/pedidos`,
    dados,
    opcoes,
  )
  return pedidoDe(corpo["pedido"])
}

export async function lerPedidos(
  opcoes: { signal?: AbortSignal; depois?: string; lado?: "recebidos" | "enviados" } = {},
): Promise<ListaDePedidos> {
  const busca = new URLSearchParams()
  if (opcoes.lado !== undefined) busca.set("lado", opcoes.lado)
  if (opcoes.depois !== undefined) busca.set("depois", opcoes.depois)
  const corpo = await ler(`/api/app/pedidos${busca.size === 0 ? "" : `?${busca}`}`, opcoes)
  return { pedidos: lista(corpo, "pedidos").map(pedidoDe), proximo: opcional(corpo, "proximo") }
}

export async function buscarPedido(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<PedidoDeServico> {
  return pedidoDe((await ler(`/api/app/pedidos/${encodeURIComponent(id)}`, opcoes))["pedido"])
}

/** Cancelar (solicitante) ou encerrar (os dois lados). O estado final vem do banco. */
export async function mudarPedido(
  id: string,
  acao: "cancelar" | "encerrar",
  opcoes: { signal?: AbortSignal } = {},
): Promise<PedidoDeServico> {
  const corpo = await enviar(
    "PATCH",
    `/api/app/pedidos/${encodeURIComponent(id)}`,
    { acao },
    opcoes,
  )
  return pedidoDe(corpo["pedido"])
}

// ── Meu negócio (F07): a ficha, o catálogo e as fotos do PRÓPRIO membro ────

export type MinhaFichaLida = Readonly<{
  ficha: MinhaFicha | null
  categorias: readonly Readonly<{ id: string; nome: string }>[]
  /** Quem grava: membro pelos RPCs da rota de negócio; prestador pela ficha dele. */
  tipoDaConta: "membro" | "prestador"
}>

export async function lerMinhaFicha(
  opcoes: { signal?: AbortSignal } = {},
): Promise<MinhaFichaLida> {
  const corpo = await ler("/api/app/negocio", opcoes)
  const tipo = corpo["tipoDaConta"]
  if (tipo !== "membro" && tipo !== "prestador") foraDoContrato()
  return {
    ficha: corpo["negocio"] === null ? null : minhaFichaDe(corpo["negocio"]),
    categorias: lista(corpo, "categorias").map((valor) => {
      const categoria = registro(valor)
      return { id: texto(categoria, "id"), nome: texto(categoria, "nome") }
    }),
    tipoDaConta: tipo,
  }
}

export async function criarMinhaFicha(
  dados: DadosDaFicha,
  opcoes: { signal?: AbortSignal } = {},
): Promise<MinhaFicha> {
  return minhaFichaDe((await enviar("POST", "/api/app/negocio", dados, opcoes))["negocio"])
}

export async function salvarMinhaFicha(
  dados: DadosDaFicha,
  opcoes: { signal?: AbortSignal } = {},
): Promise<MinhaFicha> {
  return minhaFichaDe((await enviar("PATCH", "/api/app/negocio", dados, opcoes))["negocio"])
}

/**
 * A ficha de quem tem conta de PRESTADOR (TROCA-005): os RPCs da página de
 * negócio do membro recusam essa conta, então a gravação vai pela ficha do
 * prestador. A regra é a mesma no servidor; aqui muda só a porta.
 */
export async function salvarMinhaFichaDePrestador(
  dados: DadosDaFicha,
  opcoes: { signal?: AbortSignal } = {},
): Promise<MinhaFicha> {
  return minhaFichaDe((await enviar("PATCH", "/api/app/prestador/ficha", dados, opcoes))["negocio"])
}

export async function publicarServico(
  dados: Readonly<{ titulo: string; descricao: string; precoCentavos?: number | null }>,
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly ServicoDaFicha[]> {
  return servicosDe(await enviar("POST", "/api/app/negocio/catalogo", dados, opcoes))
}

/** Muda só o preço de referência do item; `null` o tira ("sob consulta"). */
export async function mudarPrecoDoServico(
  id: string,
  precoCentavos: number | null,
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly ServicoDaFicha[]> {
  return servicosDe(
    await enviar(
      "PATCH",
      `/api/app/negocio/catalogo/${encodeURIComponent(id)}`,
      { precoCentavos },
      opcoes,
    ),
  )
}

/** Horário e bairros atendidos; o banco normaliza e o que volta é o que ficou gravado. */
export async function salvarDetalhes(
  dados: Readonly<{
    horario: string
    bairros: readonly string[]
    semana?: HorarioSemanal | null
  }>,
  opcoes: { signal?: AbortSignal } = {},
): Promise<DetalhesDaFicha> {
  const corpo = await enviar(
    "PATCH",
    "/api/app/negocio/detalhes",
    {
      horario: dados.horario.trim() === "" ? null : dados.horario.trim(),
      bairros: dados.bairros,
      ...(dados.semana === undefined ? {} : { semana: dados.semana }),
    },
    opcoes,
  )
  return detalhesDe(corpo["detalhes"])
}

/** Pausa, como atende ou pagamento: muda um só e devolve o que ficou gravado. */
export async function mudarAtendimento(
  mudanca: MudancaDeAtendimento,
  opcoes: { signal?: AbortSignal } = {},
): Promise<AtendimentoDaFicha> {
  const corpo = await enviar("PATCH", "/api/app/negocio/atendimento", mudanca, opcoes)
  return atendimentoDaFichaDe(registro(corpo["atendimento"]))
}

export async function moverServico(
  id: string,
  direcao: "cima" | "baixo",
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly ServicoDaFicha[]> {
  return servicosDe(
    await enviar(
      "PATCH",
      `/api/app/negocio/catalogo/${encodeURIComponent(id)}`,
      { direcao },
      opcoes,
    ),
  )
}

export async function removerServico(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly ServicoDaFicha[]> {
  return servicosDe(
    await enviar(
      "DELETE",
      `/api/app/negocio/catalogo/${encodeURIComponent(id)}`,
      undefined,
      opcoes,
    ),
  )
}

export async function publicarFoto(
  arquivo: File,
  legenda: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly FotoDaFicha[]> {
  const formulario = new FormData()
  formulario.set("file", arquivo)
  if (legenda.trim() !== "") formulario.set("legenda", legenda.trim())
  return fotosDe(await enviarFormulario("/api/app/negocio/fotos", formulario, opcoes))
}

export async function legendarFoto(
  id: string,
  legenda: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly FotoDaFicha[]> {
  return fotosDe(
    await enviar("PATCH", `/api/app/negocio/fotos/${encodeURIComponent(id)}`, { legenda }, opcoes),
  )
}

export async function moverFoto(
  id: string,
  direcao: "cima" | "baixo",
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly FotoDaFicha[]> {
  return fotosDe(
    await enviar("PATCH", `/api/app/negocio/fotos/${encodeURIComponent(id)}`, { direcao }, opcoes),
  )
}

export async function removerFoto(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<readonly FotoDaFicha[]> {
  return fotosDe(
    await enviar("DELETE", `/api/app/negocio/fotos/${encodeURIComponent(id)}`, undefined, opcoes),
  )
}

// ── Notas datadas da vizinhança (V1-003) ───────────────────────────────────

export async function lerNotas(
  negocioId: string,
  opcoes: { signal?: AbortSignal; depois?: string } = {},
): Promise<ListaDeNotas> {
  const busca = opcoes.depois === undefined ? "" : `?depois=${encodeURIComponent(opcoes.depois)}`
  const corpo = await ler(
    `/api/app/negocios/${encodeURIComponent(negocioId)}/notas${busca}`,
    opcoes,
  )
  return { notas: lista(corpo, "notas").map(notaDe), proximo: opcional(corpo, "proximo") }
}

export async function publicarNota(
  negocioId: string,
  textoDaNota: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<NotaDaVizinhanca> {
  const corpo = await enviar(
    "POST",
    `/api/app/negocios/${encodeURIComponent(negocioId)}/notas`,
    { texto: textoDaNota },
    opcoes,
  )
  return notaDe(corpo["nota"])
}

export async function apagarNota(
  negocioId: string,
  notaId: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<void> {
  await enviar(
    "DELETE",
    `/api/app/negocios/${encodeURIComponent(negocioId)}/notas/${encodeURIComponent(notaId)}`,
    undefined,
    opcoes,
  )
}

export type ContatoDoNegocio = Readonly<{
  tipo: "whatsapp" | "ligar"
  href: string
  rotulo: string
}>

/** Exibe o E.164 brasileiro como a pessoa lê: DDD e número, ou 0800. */
export function formatarTelefone(e164: string | null): string | null {
  if (e164 === null) return null
  const digitos = e164.replace(/\D/g, "")
  if (!digitos.startsWith("55")) return null
  const nacional = digitos.slice(2)
  if (/^800\d{7}$/.test(nacional)) {
    return `0800 ${nacional.slice(3, 6)} ${nacional.slice(6)}`
  }
  if (nacional.length === 11) {
    return `(${nacional.slice(0, 2)}) ${nacional.slice(2, 7)}-${nacional.slice(7)}`
  }
  if (nacional.length === 10) {
    return `(${nacional.slice(0, 2)}) ${nacional.slice(2, 6)}-${nacional.slice(6)}`
  }
  return null
}

/**
 * A ação de contato a partir do E.164: WhatsApp só para celular (9 dígitos após
 * o DDD começando por 9); fixo e 0800 discam. O 0800 é discado sem o +55.
 */
export function contatoDoNegocio(e164: string | null): ContatoDoNegocio | null {
  if (e164 === null) return null
  const digitos = e164.replace(/\D/g, "")
  if (!digitos.startsWith("55")) return null
  const nacional = digitos.slice(2)
  if (/^[1-9]{2}9\d{8}$/.test(nacional)) {
    return { tipo: "whatsapp", href: `https://wa.me/${digitos}`, rotulo: "Chamar no WhatsApp" }
  }
  if (/^800\d{7}$/.test(nacional)) {
    return { tipo: "ligar", href: `tel:0${nacional}`, rotulo: "Ligar para o negócio" }
  }
  if (/^[1-9]{2}\d{8}$/.test(nacional)) {
    return { tipo: "ligar", href: `tel:+${digitos}`, rotulo: "Ligar para o negócio" }
  }
  return null
}

/**
 * As categorias do relato privado sobre um negócio (V1-005). A lista é a do banco
 * (`reports_category_valor`) e a da rota; um teste confere as três. Só `seguranca` oculta o negócio
 * da listagem e da busca até a decisão da equipe: a tela não promete mais do que isso.
 */
export const CATEGORIAS_DO_RELATO = [
  { valor: "seguranca", rotulo: "Segurança", ajuda: "Risco para quem contrata ou para a casa." },
  { valor: "conduta", rotulo: "Conduta", ajuda: "Tratamento desrespeitoso ou antiético." },
  { valor: "assedio", rotulo: "Assédio", ajuda: "Abordagem insistente ou constrangedora." },
  { valor: "cobranca", rotulo: "Cobrança", ajuda: "Cobrança abusiva ou golpe." },
  { valor: "outro", rotulo: "Outro", ajuda: "Algo que não cabe nas outras." },
] as const

export type CategoriaDoRelato = (typeof CATEGORIAS_DO_RELATO)[number]["valor"]

export const EXPLICACAO_DO_RELATO_MAX = 500

/**
 * Envia o relato privado sobre o negócio. Não exige conversa nem pedido anterior. A resposta é só
 * o id do relato: nada de contagem, prazo ou estado do negócio, porque o servidor não os manda.
 */
export async function enviarRelato(
  negocioId: string,
  dados: Readonly<{ categoria: CategoriaDoRelato; explicacao: string }>,
  opcoes: { signal?: AbortSignal } = {},
): Promise<string> {
  const corpo = await enviar(
    "POST",
    `/api/app/negocios/${encodeURIComponent(negocioId)}/relatos`,
    { categoria: dados.categoria, explicacao: dados.explicacao.trim() },
    opcoes,
  )
  const relato = corpo["relato"]
  if (
    typeof relato === "object" &&
    relato !== null &&
    "id" in relato &&
    typeof relato.id === "string" &&
    relato.id !== ""
  )
    return relato.id
  throw new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}
