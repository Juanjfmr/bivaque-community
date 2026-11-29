// Catálogo das rotas do app (onda 1b).
//
// A autoridade é a seção 1 do inventário (as 33 rotas), o ADR §3.1 (a barra
// nova, com Mercado e Conversas no topo) e o §3.2 (a aba ativa). O catálogo é
// dado puro: não conhece tela, roteador nem DOM.

export const BASE_PUBLICA = "/app"

export type Aba = "inicio" | "comunidade" | "mercado" | "voce"

/** Dono fixo da aba, ou a regra de origem por entrada, ou nenhuma aba. */
export type DonoDeAba = Aba | "origem" | "sem-aba"

/** Qual casca a rota usa: a do app, a da entrada ou a do painel do dono. */
export type Casca = "app" | "entrada" | "painel"

export type ParametroDeRota = "id" | "estado" | "topico"

export type NomeDeRota =
  | "inicio"
  | "comunidade"
  | "conversas"
  | "conversa"
  | "avisos"
  | "voce"
  | "busca"
  | "catalogo"
  | "cidade"
  | "desapegos"
  | "imoveis"
  | "negocios"
  | "anuncio"
  | "negocio"
  | "pergunta"
  | "perfil"
  | "grupo"
  | "grupo-administrar"
  | "publicacao"
  | "evento"
  | "agenda"
  | "salvos"
  | "alertas-de-imovel"
  | "meus-anuncios"
  | "minhas"
  | "guia"
  | "verbete"
  | "pedidos"
  | "pedido"
  | "pedido-novo"
  | "meu-negocio"
  | "dono"
  | "entrar"
  | "privacidade"
  | "conduta"
  | "termos-de-uso"
  | "ocultados"
  | "bloqueados"
  | "ajuda"
  | "contato"
  | "chamados"
  | "apagar-conta"
  | "mercado"
  | "indisponivel"

export type Rota = {
  readonly nome: NomeDeRota
  /** Molde do endereço, com `$<parâmetro>` quando a rota tem parâmetro. */
  readonly caminho: string
  /** Forma sem parâmetro, quando a rota existe das duas maneiras. */
  readonly caminhoSemParametro: string | null
  readonly parametro: ParametroDeRota | null
  readonly titulo: string
  readonly dono: DonoDeAba
  readonly casca: Casca
  readonly raiz: boolean
  /** Pai declarado, usado pelo Voltar quando não há pai na entrada. */
  readonly pai: NomeDeRota | null
}

export const ESTADOS_DA_ENTRADA = [
  "conta",
  "vinculo",
  "grupos",
  "inicio",
  "retomar",
  "aceite",
  "cpf",
  "resultado",
  "analise",
  "documento",
  "consulta-indisponivel",
  "convite-indisponivel",
  "cidade",
  "sugestoes-grupos",
  "negocio",
  "negocio-formulario",
  "negocio-interesse",
  "boas-vindas",
  "login",
  "senha",
  "convite",
  "apagada",
  "previa-cidade",
  "interesses",
  "combinado",
  "avisos",
  "nome",
  "verificacao",
  "email",
  "codigo",
  "porta",
] as const

export type EstadoDaEntrada = (typeof ESTADOS_DA_ENTRADA)[number]

/**
 * Endereços da entrada antiga e seu destino na entrada enxuta ou na Início.
 * `documento` fica de fora: o contrato mantém a tela de documento e seus
 * caminhos de estado (análise, recusa, convite), então o endereço continua
 * válido e não é reescrito para Vínculo.
 */
export const ESTADOS_ANTIGOS_DA_ENTRADA: Readonly<Record<string, string>> = {
  negocio: "inicio",
  "negocio-formulario": "inicio",
  "negocio-interesse": "inicio",
  "sugestoes-grupos": "grupos",
  "previa-cidade": "cidade",
  interesses: "grupos",
  combinado: "inicio",
  avisos: "inicio",
  aceite: "conta",
  cpf: "vinculo",
  nome: "vinculo",
  verificacao: "vinculo",
  email: "conta",
  codigo: "conta",
  porta: "conta",
}

export function estadoCanonicoDaEntrada(estado: string): string {
  return ESTADOS_ANTIGOS_DA_ENTRADA[estado] ?? estado
}

export const SUBABAS_DO_MERCADO = ["desapegos", "imoveis", "negocios"] as const

export type SubAbaDoMercado = (typeof SUBABAS_DO_MERCADO)[number]

/**
 * Endereços antigos do Mercado (NAV-002): cada um levava a uma tela própria e
 * hoje é a mesma tela, na aba correspondente. O catálogo os mantém para o
 * roteador reconhecer o endereço e redirecionar; link interno usa o Mercado.
 */
export const ENDERECOS_ANTIGOS_DO_MERCADO: Readonly<Record<string, SubAbaDoMercado>> = {
  catalogo: "desapegos",
  desapegos: "desapegos",
  imoveis: "imoveis",
}

/** A aba pedida na busca do Mercado; sem aba (ou fora da lista) é Desapegos. */
export function lerAbaDaUrl(busca: Readonly<Record<string, unknown>>): SubAbaDoMercado {
  const valor = busca["aba"]
  return typeof valor === "string" && (SUBABAS_DO_MERCADO as readonly string[]).includes(valor)
    ? (valor as SubAbaDoMercado)
    : "desapegos"
}

/** A rota canônica de um nome: endereço antigo do Mercado é o próprio Mercado. */
export function rotaCanonica(nome: string): string {
  return ENDERECOS_ANTIGOS_DO_MERCADO[nome] === undefined ? nome : "mercado"
}

/**
 * A busca do endereço canônico de um endereço antigo do Mercado: a aba que ele
 * representava mais os filtros que vieram na URL. `null` fora dos antigos.
 */
export function buscaDoEnderecoAntigo(
  nome: string,
  busca: Readonly<Record<string, unknown>>,
): Record<string, unknown> | null {
  const aba = ENDERECOS_ANTIGOS_DO_MERCADO[nome]
  return aba === undefined ? null : { ...busca, aba }
}

type LinhaDoCatalogo = readonly [
  nome: NomeDeRota,
  caminho: string,
  titulo: string,
  dono: DonoDeAba,
  extras: {
    parametro?: ParametroDeRota
    semParametro?: string
    casca?: Casca
    raiz?: boolean
    pai?: NomeDeRota
  },
]

const LINHAS: readonly LinhaDoCatalogo[] = [
  ["inicio", "/inicio", "Bivaque", "inicio", { raiz: true }],
  ["comunidade", "/comunidade", "Comunidade", "comunidade", { raiz: true }],
  ["conversas", "/conversas", "Conversas", "sem-aba", { raiz: true }],
  ["conversa", "/conversa/$id", "Conversa", "sem-aba", { parametro: "id", pai: "conversas" }],
  // Avisos (F09) é tela própria, fora das 33 do inventário: a lista de avisos
  // da web antiga vira página no app, aberta pelo sino da Início.
  ["avisos", "/avisos", "Avisos", "sem-aba", { pai: "inicio" }],
  ["voce", "/voce", "Você", "voce", { raiz: true }],
  ["busca", "/busca", "Buscar", "origem", { pai: "inicio" }],
  // Endereços antigos do Mercado (NAV-002): as três telas viraram uma só em
  // `/mercado`, com a aba na busca. Estas linhas existem para o roteador
  // reconhecer o endereço e redirecionar em replace; link interno não as usa.
  ["catalogo", "/catalogo", "Desapegos", "mercado", { pai: "inicio" }],
  // A consulta de cidade (CIDADE-169): a tela da cidade da pessoa (`/cidade/atual`)
  // e a de QUALQUER cidade do catálogo (`/cidade/<id>`). É leitura — a leitura de
  // outra cidade é a regra aprovada em 25/09/2026. Não acende aba: chega-se pelo
  // chip da casca.
  ["cidade", "/cidade/$id", "Cidade", "origem", { parametro: "id", pai: "inicio" }],
  ["desapegos", "/desapegos", "Desapegos", "mercado", { pai: "inicio" }],
  ["imoveis", "/imoveis", "Imóveis", "mercado", { pai: "inicio" }],
  ["negocios", "/negocios", "Mercado da cidade", "mercado", { pai: "inicio" }],
  ["mercado", "/mercado", "Mercado", "mercado", { pai: "inicio" }],
  ["anuncio", "/anuncio/$id", "Anúncio", "mercado", { parametro: "id", pai: "mercado" }],
  ["negocio", "/negocio/$id", "Negócio local", "mercado", { parametro: "id", pai: "negocios" }],
  ["pergunta", "/pergunta/$id", "Indicação", "comunidade", { parametro: "id", pai: "comunidade" }],
  // O perfil de outra pessoa (F10): identidade e atividade que o LEITOR pode
  // ver. Não acende aba: chega-se por um nome, de qualquer jornada.
  ["perfil", "/perfil/$id", "Perfil", "origem", { parametro: "id", pai: "inicio" }],
  ["grupo", "/grupo/$id", "Grupo", "comunidade", { parametro: "id", pai: "comunidade" }],
  [
    "grupo-administrar",
    "/grupo/$id/administrar",
    "Grupo",
    "comunidade",
    { parametro: "id", pai: "grupo" },
  ],
  [
    "publicacao",
    "/publicacao/$id",
    "Publicação",
    "comunidade",
    { parametro: "id", pai: "comunidade" },
  ],
  ["evento", "/evento/$id", "Encontro", "origem", { parametro: "id", pai: "agenda" }],
  ["agenda", "/agenda", "Agenda da cidade", "origem", { pai: "inicio" }],
  ["salvos", "/salvos", "Salvos", "origem", { pai: "voce" }],
  // Alertas de busca de imóvel (F06, RUN-169): a tela que a web servia em
  // /imoveis/alertas. Entra por Você, como as irmãs, e não acende aba própria.
  ["alertas-de-imovel", "/imoveis/alertas", "Alertas de imóvel", "origem", { pai: "voce" }],
  ["meus-anuncios", "/meus-anuncios", "Meus anúncios", "origem", { pai: "voce" }],
  ["minhas", "/minhas", "Minhas indicações", "comunidade", { pai: "comunidade" }],
  // Título dependente da cidade: o molde fica no catálogo e a cidade é dado.
  ["guia", "/guia", "Guia de {cidade}", "origem", { pai: "inicio" }],
  // O verbete do Guia (F08) é a referência em tela própria, alcançável por
  // endereço: `/app/guia/<id>` sobrevive à recarga e o Voltar do sistema volta
  // para a lista.
  ["verbete", "/guia/$id", "Referência", "origem", { parametro: "id", pai: "guia" }],
  ["pedidos", "/pedidos", "Pedidos de serviço", "voce", { pai: "voce" }],
  ["pedido", "/pedido/$id", "Pedido de serviço", "origem", { parametro: "id", pai: "pedidos" }],
  // F07 (RUN-177): o pedido ganhou URL própria, com o negócio no `?destino=`.
  // É a MESMA folha da ficha, agora endereçável — chega-se de dentro do app e
  // de um link antigo do Criar.
  ["pedido-novo", "/pedidos/novo", "Pedir orçamento", "origem", { pai: "negocios" }],
  // Meu negócio: a gestão da ficha do próprio membro (ficha, catálogo e fotos).
  // Não é detalhe de negócio nenhum (`/negocio/$id`), então tem endereço e
  // nome próprios, e mora em Você como as outras telas da própria pessoa.
  ["meu-negocio", "/meu-negocio", "Meu negócio", "voce", { pai: "voce" }],
  ["dono", "/dono", "Painel do Bivaque", "sem-aba", { casca: "painel", pai: "inicio" }],
  [
    "entrar",
    "/entrar/$estado",
    "Bivaque",
    "sem-aba",
    { parametro: "estado", semParametro: "/entrar", casca: "entrada", pai: "inicio" },
  ],
  ["privacidade", "/privacidade", "Política de privacidade", "voce", { pai: "voce" }],
  ["conduta", "/conduta", "Código de conduta", "voce", { pai: "voce" }],
  // Termo de Uso (v3 do lote legal): página legal aberta pelo aceite e pelo
  // Você, fora das 33 do inventário, como os Avisos.
  ["termos-de-uso", "/termos-de-uso", "Termo de Uso", "voce", { pai: "voce" }],
  ["ocultados", "/ocultados", "Ocultados", "voce", { pai: "voce" }],
  ["bloqueados", "/bloqueados", "Pessoas bloqueadas", "voce", { pai: "voce" }],
  [
    "ajuda",
    "/ajuda/$topico",
    "Ajuda",
    "voce",
    { parametro: "topico", semParametro: "/ajuda", pai: "voce" },
  ],
  ["contato", "/contato", "Fale com a gente", "voce", { pai: "ajuda" }],
  ["chamados", "/chamados", "Meus chamados", "voce", { pai: "ajuda" }],
  ["apagar-conta", "/apagar-conta", "Apagar a conta", "voce", { pai: "voce" }],
  ["indisponivel", "/indisponivel", "Página indisponível", "origem", {}],
]

export const ROTAS: readonly Rota[] = LINHAS.map(([nome, caminho, titulo, dono, extras]) => ({
  nome,
  caminho,
  caminhoSemParametro: extras.semParametro ?? null,
  parametro: extras.parametro ?? null,
  titulo,
  dono,
  casca: extras.casca ?? "app",
  raiz: extras.raiz ?? false,
  pai: extras.pai ?? null,
}))

/** Os 33 nomes da seção 1 do inventário, sem as rotas internas do app. */
export const NOMES_DAS_33: readonly NomeDeRota[] = ROTAS.filter(
  (rota) =>
    rota.nome !== "grupo-administrar" &&
    rota.nome !== "mercado" &&
    rota.nome !== "indisponivel" &&
    rota.nome !== "avisos" &&
    rota.nome !== "termos-de-uso" &&
    rota.nome !== "verbete" &&
    rota.nome !== "perfil" &&
    rota.nome !== "cidade" &&
    rota.nome !== "alertas-de-imovel" &&
    rota.nome !== "pedido-novo" &&
    rota.nome !== "meu-negocio",
).map((rota) => rota.nome)

const POR_NOME: Readonly<Record<string, Rota | undefined>> = Object.fromEntries(
  ROTAS.map((rota) => [rota.nome, rota]),
)

export function rotaPorNome(nome: string): Rota | undefined {
  return POR_NOME[nome]
}

/**
 * A rota pelo caminho do roteador (o `routeId`), que é o próprio molde do
 * catálogo. Evita depender do caminho resolvido, que carrega o parâmetro.
 */
export function rotaPeloCaminho(caminho: string): Rota | undefined {
  // A raiz da base pública é o Início: `/app` leva ao início.
  if (caminho === "/" || caminho === "") return POR_NOME["inicio"]
  return ROTAS.find((rota) => rota.caminho === caminho || rota.caminhoSemParametro === caminho)
}

const LINHA_INDISPONIVEL: Rota = {
  nome: "indisponivel",
  caminho: "/indisponivel",
  caminhoSemParametro: null,
  parametro: null,
  titulo: "Página indisponível",
  dono: "origem",
  casca: "app",
  raiz: false,
  pai: null,
}

export const ROTA_INDISPONIVEL: Rota = POR_NOME["indisponivel"] ?? LINHA_INDISPONIVEL

export function tituloDaRota(nome: string, cidade?: string): string {
  const rota = rotaPorNome(nome)
  if (!rota) throw new Error(`Rota desconhecida: ${nome}`)
  return rota.titulo.replace("{cidade}", cidade ?? "{cidade}")
}

/**
 * Monta o caminho do roteador (sem a base pública). Sem o parâmetro
 * obrigatório, devolve `null` quando a rota não tem forma sem parâmetro.
 */
export function caminhoComParametros(
  nome: string,
  parametros?: Readonly<Record<string, string>> | undefined,
): string | null {
  const rota = rotaPorNome(nome)
  if (!rota) return null
  if (rota.parametro === null) return rota.caminho
  const valor = parametros?.[rota.parametro]
  if (valor === undefined || valor === "") {
    return rota.caminhoSemParametro
  }
  return rota.caminho.replace(`$${rota.parametro}`, encodeURIComponent(valor))
}

export function urlPublica(
  nome: string,
  parametros?: Readonly<Record<string, string>> | undefined,
): string | null {
  const caminho = caminhoComParametros(nome, parametros)
  return caminho === null ? null : `${BASE_PUBLICA}${caminho}`
}

export type ValidacaoDeParametros = { ok: true } | { ok: false; motivo: string }

export function validarParametros(
  nome: string,
  parametros: Readonly<Record<string, string | undefined>>,
): ValidacaoDeParametros {
  const rota = rotaPorNome(nome)
  if (!rota) return { ok: false, motivo: `Rota desconhecida: ${nome}` }
  if (rota.parametro === null) return { ok: true }

  const valor = parametros[rota.parametro]
  if (valor === undefined) {
    // As rotas que existem nas duas formas (`entrar`, `ajuda`) valem sem o
    // parâmetro; as demais precisam dele para a tela existir.
    return rota.caminhoSemParametro === null
      ? { ok: false, motivo: `Falta o parâmetro ${rota.parametro}.` }
      : { ok: true }
  }
  if (valor.trim() === "") {
    return { ok: false, motivo: `Falta o parâmetro ${rota.parametro}.` }
  }
  if (rota.nome === "entrar" && !(ESTADOS_DA_ENTRADA as readonly string[]).includes(valor)) {
    return { ok: false, motivo: `Passo de entrada desconhecido: ${valor}` }
  }
  return { ok: true }
}
