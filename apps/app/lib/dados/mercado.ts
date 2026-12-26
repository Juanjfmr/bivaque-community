import { enviar, FalhaDaApi, ler } from "../api/cliente"
import { fotoParaEnvio } from "./foto"

/**
 * A porta do Mercado (LAN-F06, no molde da porta de eventos / ADR-20261105 §2):
 * fala só com `/api/app/mercado` e traduz o corpo para o que a tela desenha.
 *
 * Regra do molde: um campo obrigatório que chega torto é FALHA de serviço, nunca
 * lista vazia nem item silencioso. Renderizar resposta quebrada como "nada
 * anunciado" é o bug que o `apps/app/AGENTS.md` chama pelo nome.
 *
 * Este módulo não conhece a demonstração: nada de `@/lib/dados` (índice) aqui.
 */

export type AnuncioTipo = "item" | "property"

export type AnuncioDaLista = Readonly<{
  id: string
  tipo: AnuncioTipo
  titulo: string
  descricao: string | null
  precoCents: number | null
  deal: string | null
  bairro: string | null
  cidade: string | null
  status: string
  /** Mês previsto da mudança, `MM/AAAA`; `null` fora da coleção Mudança. Nunca há dia. */
  mesDaMudanca: string | null
  condicao: string | null
  categoria: string | null
  quartos: number | null
  tipoImovel: string | null
  areaM2: number | null
  condoFeeCents: number | null
  /** URL assinada pronta, ou null quando o anúncio não tem foto. */
  foto: string | null
  /** O marcador da pessoa, vindo da lista/detalhe — nunca do aparelho. */
  salvo: boolean
  criadoEm: string | null
  /**
   * Como o anunciante escolheu aparecer (RUN-175). `null` no anúncio publicado
   * antes do CEP; a tela mostra bairro · cidade nos dois casos.
   */
  localizacaoPublica: "exata" | "aproximada" | null
  /** CEP do próprio anúncio — só o dono recebe (lista de gestão e detalhe). */
  cep: string | null
  /** Observação de retirada; o servidor manda no detalhe e em "meus". Nulo é "a combinar". */
  retirada: string | null
  /** Último dia de disponibilidade, `AAAA-MM-DD`; nulo é "a combinar". */
  disponivelAte: string | null
  /** Último dia na lista, `AAAA-MM-DD`, inclusive sem data informada; nulo é sem prazo. */
  naListaAte: string | null
  /** Chave da forma de pagamento; nulo é "a combinar". */
  pagamento: string | null
  /** Quando o próprio anúncio mudou pela última vez; só o dono recebe. */
  mexidoEm: string | null
  /**
   * Anúncio de valor zero encerrado com `sell`: o banco grava `sold`, a tela
   * mostra como doado. Estado novo no banco não existe.
   */
  doado: boolean
}>

export type FotoDoDono = Readonly<{ id: string; url: string | null }>

export type AnuncioDetalhado = Readonly<
  AnuncioDaLista & {
    /** Só existe quando o anunciante escolheu o local exato. */
    endereco: string | null
    donoNome: string | null
    /** Id de quem anuncia, para abrir o perfil. */
    donoId: string | null
    fotos: readonly string[]
    /** Só para o dono: as fotos com id, para a edição. `url` nula é foto que não abriu agora. */
    fotosDoDono: readonly FotoDoDono[]
    meu: boolean
    salvo: boolean
  }
>

/** O que a tela pede. `tipo` é obrigatório; os filtros de imóvel não valem para item. */
export type FiltrosDoMercado = Readonly<{
  tipo: AnuncioTipo
  ordem?: "recent" | "price_asc" | "price_desc"
  /** Busca no título, no servidor. */
  q?: string
  /** Bairro (`ilike`), inclusive o que vem do link de alerta. */
  bairro?: string
  /** Aluguel ou venda — só o imóvel tem o satélite que responde por ele. */
  tipoNegocio?: "rent" | "sale"
  quartos?: number
  valorMax?: number
  /** Faixa do desapego, em centavos: é o preço de `price_cents`. Zero vale (doação). */
  precoMinCents?: number
  precoMaxCents?: number
  /** Categoria do desapego (chave do catálogo, como `casa_moveis`); "todos" ou vazio não filtra. */
  categoria?: string
  /** Condições do desapego (chaves do catálogo); mais de uma soma com OU no servidor. */
  condicoes?: readonly string[]
  /** Somente doação: preço zero, filtrado no servidor. */
  somenteDoacao?: boolean
  /** Coleção Mudança (V1-005): só desapegos com mês previsto, do mês corrente em diante. */
  colecao?: "mudanca"
  /** Mês da coleção, `MM/AAAA`; só vale com `colecao: "mudanca"`. */
  mes?: string
  tipoImovel?: string
  depois?: string
  /** Página (1-based) que a URL pediu: a porta persegue o cursor até ela. */
  pagina?: number
}>

export type ListaDoMercado = Readonly<{
  anuncios: readonly AnuncioDaLista[]
  /** Cursor opaco da próxima página: a tela só devolve o que recebeu. */
  proximo: string | null
  cidade: string | null
}>

type Corpo = Record<string, unknown>

function foraDoContrato(): FalhaDaApi {
  return new FalhaDaApi("indisponivel", 0, null, "Resposta do servidor fora do contrato.")
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor !== "" ? valor : null
}

function exigirTexto(corpo: Corpo, chave: string): string {
  const valor = texto(corpo[chave])
  if (valor === null) throw foraDoContrato()
  return valor
}

function exigirRegistro(valor: unknown): Corpo {
  if (valor === null || typeof valor !== "object" || Array.isArray(valor)) throw foraDoContrato()
  return valor as Corpo
}

/** Ausência é null (campo sem dado); valor torto é falha de contrato. */
function numeroOuNulo(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null
  if (typeof valor !== "number" || !Number.isFinite(valor)) throw foraDoContrato()
  return valor
}

function exigirTipo(valor: unknown): AnuncioTipo {
  if (valor === "item" || valor === "property") return valor
  throw foraDoContrato()
}

/** `MM/AAAA` e nada além: qualquer outra forma (dia, ISO) vira "sem mês", nunca é repassada. */
export function lerMesDaMudanca(valor: unknown): string | null {
  return typeof valor === "string" && /^(0[1-9]|1[0-2])\/[0-9]{4}$/.test(valor) ? valor : null
}

/** A escolha publicada: só os dois valores do contrato; o resto é "sem escolha". */
function lerLocalizacaoPublica(valor: unknown): "exata" | "aproximada" | null {
  return valor === "exata" || valor === "aproximada" ? valor : null
}

function lerAnuncio(corpo: Corpo): AnuncioDaLista {
  const status = exigirTexto(corpo, "status")
  const precoCents = numeroOuNulo(corpo["precoCents"])
  return {
    id: exigirTexto(corpo, "id"),
    tipo: exigirTipo(corpo["tipo"]),
    titulo: exigirTexto(corpo, "titulo"),
    descricao: texto(corpo["descricao"]),
    precoCents,
    deal: texto(corpo["deal"]),
    bairro: texto(corpo["bairro"]),
    cidade: texto(corpo["cidade"]),
    status,
    mesDaMudanca: lerMesDaMudanca(corpo["mesDaMudanca"]),
    condicao: texto(corpo["condicao"]),
    categoria: texto(corpo["categoria"]),
    quartos: numeroOuNulo(corpo["quartos"]),
    tipoImovel: texto(corpo["tipoImovel"]),
    areaM2: numeroOuNulo(corpo["areaM2"]),
    condoFeeCents: numeroOuNulo(corpo["condoFeeCents"]),
    foto: texto(corpo["foto"]),
    // Campo aditivo: a lista da cidade e a dos salvos mandam; detalhe também.
    salvo: corpo["salvo"] === true,
    criadoEm: texto(corpo["criadoEm"]),
    // Aditivo do RUN-175: anúncio publicado antes do CEP não tem escolha.
    localizacaoPublica: lerLocalizacaoPublica(corpo["localizacaoPublica"]),
    // Só a lista de gestão e o detalhe do dono mandam o CEP.
    cep: texto(corpo["cep"]),
    // Campos aditivos do detalhe e de "meus"; ausentes na lista valem null.
    retirada: texto(corpo["retirada"]),
    disponivelAte: texto(corpo["disponivelAte"]),
    naListaAte: texto(corpo["naListaAte"]),
    pagamento: texto(corpo["pagamento"]),
    mexidoEm: texto(corpo["mexidoEm"]),
    // `sold` com preço zero é exibido como doado, sem estado novo no banco.
    doado: status === "sold" && precoCents === 0,
  }
}

/**
 * Anúncios reais da cidade da sessão, por aba. Os filtros de imóvel (`quartos`,
 * `valor_max`, `tipo_imovel`) só vão na query com `tipo=property`: com item o
 * servidor os recusaria, e montar parâmetro inválido é o mesmo erro.
 *
 * `pagina` existe para link antigo com `?pagina=N`: a porta persegue o cursor
 * do servidor página a página e devolve a página pedida — sem inventar offset.
 */
export async function lerMercado(
  filtros: FiltrosDoMercado,
  opcoes: { signal?: AbortSignal } = {},
): Promise<ListaDoMercado> {
  const alvo =
    Number.isInteger(filtros.pagina) && (filtros.pagina ?? 1) > 1
      ? Math.min(filtros.pagina as number, 25)
      : 1
  let atual = await lerPaginaMercado(filtros, opcoes)
  for (let pagina = 1; pagina < alvo; pagina++) {
    if (atual.proximo === null || opcoes.signal?.aborted) break
    atual = await lerPaginaMercado({ ...filtros, depois: atual.proximo, pagina: 1 }, opcoes)
  }
  return atual
}

async function lerPaginaMercado(
  filtros: FiltrosDoMercado,
  opcoes: { signal?: AbortSignal },
): Promise<ListaDoMercado> {
  const busca = new URLSearchParams({ tipo: exigirTipo(filtros.tipo) })
  if (filtros.ordem !== undefined) busca.set("ordem", filtros.ordem)
  if (filtros.q !== undefined && filtros.q !== "") busca.set("q", filtros.q)
  if (filtros.bairro !== undefined && filtros.bairro !== "") busca.set("bairro", filtros.bairro)
  if (filtros.tipo === "property") {
    if (filtros.quartos !== undefined && filtros.quartos > 0) {
      busca.set("quartos", String(filtros.quartos))
    }
    if (filtros.valorMax !== undefined && filtros.valorMax > 0) {
      busca.set("valor_max", String(filtros.valorMax))
    }
    if (filtros.tipoNegocio !== undefined) busca.set("tipo_negocio", filtros.tipoNegocio)
    if (
      filtros.tipoImovel !== undefined &&
      filtros.tipoImovel !== "" &&
      filtros.tipoImovel !== "todos"
    ) {
      busca.set("tipo_imovel", filtros.tipoImovel)
    }
  } else {
    if (filtros.colecao === "mudanca") {
      busca.set("colecao", "mudanca")
      if (filtros.mes !== undefined && filtros.mes !== "") busca.set("mes", filtros.mes)
    }
    // A faixa do desapego é `price_cents` em centavos; com imóvel a rota
    // recusaria a chave, então ela só vai na aba certa. Zero não se perde:
    // `preco_max=0` é o teto que a doação usa.
    if (filtros.precoMinCents !== undefined && filtros.precoMinCents >= 0) {
      busca.set("preco_min", String(filtros.precoMinCents))
    }
    if (filtros.precoMaxCents !== undefined && filtros.precoMaxCents >= 0) {
      busca.set("preco_max", String(filtros.precoMaxCents))
    }
    if (
      filtros.categoria !== undefined &&
      filtros.categoria !== "" &&
      filtros.categoria !== "todos"
    ) {
      busca.set("categoria", filtros.categoria)
    }
    for (const condicao of filtros.condicoes ?? []) busca.append("condicao", condicao)
    if (filtros.somenteDoacao === true) busca.set("doacao", "1")
  }
  if (filtros.depois !== undefined) busca.set("depois", filtros.depois)

  const corpo = await ler(`/api/app/mercado?${busca.toString()}`, opcoes)
  const lista = corpo["anuncios"]
  if (!Array.isArray(lista)) throw foraDoContrato()
  return {
    anuncios: lista.map((linha) => lerAnuncio(exigirRegistro(linha))),
    proximo: texto(corpo["proximo"]),
    cidade: texto(corpo["cidade"]),
  }
}

function lerFotosDoDono(valor: unknown): readonly FotoDoDono[] {
  if (valor === undefined) return []
  if (!Array.isArray(valor)) throw foraDoContrato()
  return valor.map((linha) => {
    const foto = exigirRegistro(linha)
    return { id: exigirTexto(foto, "id"), url: texto(foto["url"]) }
  })
}

export async function buscarAnuncio(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<AnuncioDetalhado> {
  const corpo = exigirRegistro(
    (await ler(`/api/app/mercado/${encodeURIComponent(id)}`, opcoes))["anuncio"],
  )
  const fotos = corpo["fotos"]
  if (!Array.isArray(fotos) || !fotos.every((foto) => typeof foto === "string"))
    throw foraDoContrato()
  return {
    ...lerAnuncio(corpo),
    endereco: texto(corpo["endereco"]),
    donoNome: texto(corpo["donoNome"]),
    donoId: texto(corpo["donoId"]),
    fotos,
    fotosDoDono: lerFotosDoDono(corpo["fotosDoDono"]),
    meu: corpo["meu"] === true,
  }
}

export async function lerMeusAnuncios(
  opcoes: { signal?: AbortSignal; depois?: string; vencidos?: boolean } = {},
): Promise<ListaDoMercado> {
  const busca = new URLSearchParams()
  // Só os desapegos cujo prazo terminou e que esperam o "Já vendeu?".
  if (opcoes.vencidos === true) busca.set("vencidos", "1")
  if (opcoes.depois !== undefined) busca.set("depois", opcoes.depois)
  const corpo = await ler(`/api/app/mercado/meus?${busca}`, opcoes)
  const anuncios = corpo["anuncios"]
  if (!Array.isArray(anuncios)) throw foraDoContrato()
  return {
    anuncios: anuncios.map((linha) => lerAnuncio(exigirRegistro(linha))),
    proximo: corpo["proximo"] === null ? null : exigirTexto(corpo, "proximo"),
    cidade: texto(corpo["cidade"]),
  }
}

/** "Tenho interesse": abre (ou reaproveita) a conversa com quem anuncia. */
export async function abrirInteresse(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<string> {
  const corpo = await enviar(
    "POST",
    `/api/app/mercado/${encodeURIComponent(id)}/interesse`,
    {},
    opcoes,
  )
  return exigirTexto(corpo, "conversaId")
}

/** O que a tela de gestão envia para editar o próprio desapego. */
export type EdicaoDoDesapego = Readonly<{
  titulo: string
  bairro: string
  preco: string
  descricao: string
  categoria: string
  condicao: string
  /** RUN-175: opcional; com CEP a coordenada é sempre aproximada. */
  cep?: string
  /** Observação de retirada; ausente preserva a gravada, vazio apaga. */
  retirada?: string
  /** Último dia de disponibilidade, `AAAA-MM-DD`; ausente preserva, vazio apaga. */
  disponivelAte?: string
  /** Chave da forma de pagamento; ausente preserva, vazio apaga. */
  pagamento?: string
  /** O conjunto inteiro, na ordem da galeria; ausente = as fotos continuam como estão. */
  fotos?: readonly FotoDaEdicao[]
}>

/** A foto que já está no anúncio (`id`) ou uma nova (`nova`, data URL local). */
export type FotoDaEdicao = Readonly<{ id: string }> | Readonly<{ nova: string }>

/**
 * Grava a edição do próprio anúncio. A validação é a mesma da web, no servidor;
 * a tela só mostra o erro e preserva o que foi digitado.
 */
export async function editarDesapego(
  id: string,
  dados: EdicaoDoDesapego,
  opcoes: { signal?: AbortSignal } = {},
): Promise<void> {
  const fotos = dados.fotos?.map((foto) => ("id" in foto ? foto : fotoParaEnvio(foto.nova)))
  await enviar(
    "PATCH",
    `/api/app/mercado/${encodeURIComponent(id)}`,
    {
      titulo: dados.titulo,
      bairro: dados.bairro,
      preco: dados.preco.replace(".", ","),
      descricao: dados.descricao,
      categoria: dados.categoria,
      condicao: dados.condicao,
      ...(dados.cep === undefined ? {} : { cep: dados.cep }),
      ...(dados.retirada === undefined ? {} : { retirada: dados.retirada }),
      ...(dados.disponivelAte === undefined ? {} : { disponivelAte: dados.disponivelAte }),
      ...(dados.pagamento === undefined ? {} : { pagamento: dados.pagamento }),
      ...(fotos === undefined ? {} : { fotos }),
    },
    opcoes,
  )
}

/**
 * O imóvel no vocabulário da web: o mesmo rascunho que o formulário de Moradia
 * enviava (título, negócio, tipo, valor do lado do negócio, quartos, área...).
 * É de propósito que não há tradução no meio — o servidor valida com
 * `validatePropertyDraft`, a mesma função da tela antiga.
 */
export type DadosDoImovel = Readonly<{
  title: string
  deal: "rent" | "sale"
  propertyType: "apartment" | "house"
  /** O valor do campo único de preço, em reais inteiros (a validação recusa centavos). */
  valor: string
  bedrooms: string
  areaM2: string
  description: string
  neighborhood: string
  /** Opcional: vazio é "não informar", nunca erro. Ausente preserva o gravado. */
  address?: string
  /**
   * RUN-175: o CEP do imóvel é obrigatório no criar e na primeira edição do
   * imóvel antigo. Ausente preserva o gravado (quem preenche é a edição).
   */
  cep?: string
  /** Como o anúncio aparece; ausente no PATCH preserva o gravado. */
  localizacaoPublica?: "exata" | "aproximada"
}>

function corpoDoImovel(dados: DadosDoImovel, extras: { vagas?: string } = {}) {
  return {
    title: dados.title,
    deal: dados.deal,
    propertyType: dados.propertyType,
    // Aluguel e venda são exclusivos: o lado que não é o negócio vai vazio.
    rent: dados.deal === "rent" ? dados.valor : "",
    salePrice: dados.deal === "sale" ? dados.valor : "",
    bedrooms: dados.bedrooms,
    areaM2: dados.areaM2,
    description: dados.description,
    neighborhood: dados.neighborhood,
    ...(dados.address === undefined ? {} : { address: dados.address }),
    ...(dados.cep === undefined ? {} : { cep: dados.cep }),
    ...(dados.localizacaoPublica === undefined
      ? {}
      : { localizacaoPublica: dados.localizacaoPublica }),
    ...(extras.vagas === undefined ? {} : { parkingSpots: extras.vagas }),
  }
}

/**
 * Publica o imóvel pelo POST do Mercado (`kind: "property"`). `vagas` só na
 * criação: a leitura do app não devolve vagas, então a edição não a manda e o
 * servidor preserva a gravada.
 */
export async function publicarImovel(
  dados: DadosDoImovel & Readonly<{ vagas: string }>,
  opcoes: { signal?: AbortSignal } = {},
): Promise<string> {
  const corpo = await enviar(
    "POST",
    "/api/app/mercado",
    { kind: "property", ...corpoDoImovel(dados, { vagas: dados.vagas }) },
    opcoes,
  )
  const anuncio = corpo["anuncio"]
  if (
    typeof anuncio === "object" &&
    anuncio !== null &&
    "id" in anuncio &&
    typeof anuncio.id === "string" &&
    anuncio.id !== ""
  )
    return anuncio.id
  throw new FalhaDaApi("indisponivel", 0)
}

/** Grava a edição do próprio imóvel pelo PATCH; o servidor valida e decide. */
export async function editarImovel(
  id: string,
  dados: DadosDoImovel,
  opcoes: { signal?: AbortSignal } = {},
): Promise<void> {
  await enviar("PATCH", `/api/app/mercado/${encodeURIComponent(id)}`, corpoDoImovel(dados), opcoes)
}

/** Ações de situação que o app oferece — o servidor decide a passagem. */
export type AcaoDeSituacao = "pause" | "reactivate" | "close" | "sell"

/** Pausar, reativar, encerrar ou marcar vendido; devolve a situação nova. */
export async function mudarSituacao(
  id: string,
  acao: AcaoDeSituacao,
  opcoes: { signal?: AbortSignal } = {},
): Promise<string> {
  const corpo = await enviar(
    "POST",
    `/api/app/mercado/${encodeURIComponent(id)}/situacao`,
    { acao },
    opcoes,
  )
  return exigirTexto(corpo, "status")
}

/** "Ainda tenho": confirma o próprio desapego; vencido ou perto do fim ganha mais prazo. */
export async function excluirAnuncio(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<void> {
  const corpo = await enviar(
    "DELETE",
    `/api/app/mercado/${encodeURIComponent(id)}`,
    undefined,
    opcoes,
  )
  if (corpo["removido"] !== true) throw foraDoContrato()
}

export async function renovarAnuncio(
  id: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<Readonly<{ naListaAte: string | null; renovado: boolean }>> {
  const corpo = await enviar(
    "POST",
    `/api/app/mercado/${encodeURIComponent(id)}/renovar`,
    undefined,
    opcoes,
  )
  return { naListaAte: texto(corpo["naListaAte"]), renovado: corpo["renovado"] === true }
}

/**
 * Salvar (`ativo`) ou dessalvar um anúncio. Uma chamada, um verbo: o servidor
 * grava em `listing_saves` com o usuário da SESSÃO. A tela já mostrou o estado
 * novo; falhou, ela volta atrás com a mensagem daqui.
 */
export async function marcarSalvoAnuncio(
  id: string,
  ativo: boolean,
  opcoes: { signal?: AbortSignal } = {},
): Promise<void> {
  await enviar(
    ativo ? "POST" : "DELETE",
    `/api/app/mercado/${encodeURIComponent(id)}/salvo`,
    undefined,
    opcoes,
  )
}

export type ListaDeSalvos = Readonly<{
  anuncios: readonly AnuncioDaLista[]
  proximo: string | null
}>

/** Os anúncios salvos de uma aba (`item` ou `property`), na ordem do salvamento. */
export async function listarAnunciosSalvos(
  filtros: Readonly<{ tipo: AnuncioTipo; depois?: string; limite?: number }>,
  opcoes: { signal?: AbortSignal } = {},
): Promise<ListaDeSalvos> {
  const busca = new URLSearchParams({ tipo: exigirTipo(filtros.tipo) })
  if (filtros.depois !== undefined) busca.set("depois", filtros.depois)
  if (filtros.limite !== undefined) busca.set("limite", String(filtros.limite))
  const corpo = await ler(`/api/app/mercado/salvos?${busca.toString()}`, opcoes)
  const anuncios = corpo["anuncios"]
  if (!Array.isArray(anuncios)) throw foraDoContrato()
  const proximo = corpo["proximo"]
  if (proximo !== null && typeof proximo !== "string") throw foraDoContrato()
  return {
    anuncios: anuncios.map((linha) => lerAnuncio(exigirRegistro(linha))),
    proximo,
  }
}
