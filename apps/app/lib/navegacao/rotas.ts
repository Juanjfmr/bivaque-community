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
  | "anunciar"
  | "editar-anuncio"
  | "negocio"
  | "sugerir-negocio"
  | "pergunta"
  | "perguntar"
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
  | "mudanca"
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

export {
  ESTADOS_ANTIGOS_DA_ENTRADA,
  estadoCanonicoDaEntrada,
} from "@bivaque/contracts/entrada"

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
  ["anuncio", "/anuncio/$id", "Anúncio", "comunidade", { parametro: "id", pai: "comunidade" }],
  // Publicar e editar desapego (F06): o anúncio de item tem detalhe próprio e
  // o formulário nasce e edita a partir dele, na aba Comunidade.
  ["anunciar", "/anunciar", "Anunciar desapego", "comunidade", { pai: "comunidade" }],
  [
    "editar-anuncio",
    "/anuncio/$id/editar",
    "Editar anúncio",
    "comunidade",
    { parametro: "id", pai: "anuncio" },
  ],
  ["negocio", "/negocio/$id", "Negócio local", "mercado", { parametro: "id", pai: "negocios" }],
  ["sugerir-negocio", "/negocios/sugerir", "Sugerir um negócio", "mercado", { pai: "negocios" }],
  ["pergunta", "/pergunta/$id", "Indicação", "comunidade", { parametro: "id", pai: "comunidade" }],
  ["perguntar", "/perguntar", "Perguntar", "comunidade", { pai: "comunidade" }],
  // O perfil de outra pessoa (F10): identidade e atividade que o LEITOR pode
  // ver. Chega-se só pelo nome de quem perguntou ou respondeu, na Comunidade.
  ["perfil", "/perfil/$id", "Perfil", "comunidade", { parametro: "id", pai: "comunidade" }],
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
  // F12: a lista de chegada de quem está se mudando; mora em Você e também
  // abre pelo cartão do Explorar. Não acende aba própria.
  ["mudanca", "/mudanca", "Minha mudança", "voce", { pai: "voce" }],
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
    rota.nome !== "meu-negocio" &&
    rota.nome !== "sugerir-negocio" &&
    rota.nome !== "perguntar" &&
    rota.nome !== "anunciar" &&
    rota.nome !== "editar-anuncio" &&
    rota.nome !== "mudanca",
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
  const direta = ROTAS.find(
    (rota) => rota.caminho === caminho || rota.caminhoSemParametro === caminho,
  )
  if (direta !== undefined) return direta
  // Caminho resolvido de uma rota com parâmetro (`/negocio/<id>`): casa o molde
  // com um valor num só segmento, para título e aba da ficha continuarem certos.
  return ROTAS.find((rota) => coincideComMolde(caminho, rota))
}

function coincideComMolde(caminho: string, rota: Rota): boolean {
  if (rota.parametro === null) return false
  const partes = rota.caminho.split(`$${rota.parametro}`)
  const antes = partes[0]
  const depois = partes[1]
  if (antes === undefined || depois === undefined) return false
  if (!caminho.startsWith(antes) || !caminho.endsWith(depois)) return false
  const valor = caminho.slice(antes.length, caminho.length - depois.length)
  return valor !== "" && !valor.includes("/")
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

export {
  buscaDoEnderecoAntigo,
  caminhoComParametros,
  ENDERECOS_ANTIGOS_DO_MERCADO,
  lerAbaDaUrl,
  rotaCanonica,
  SUBABAS_DO_MERCADO,
  type SubAbaDoMercado,
  tituloDaRota,
  urlPublica,
  type ValidacaoDeParametros,
  validarParametros,
} from "./rotas-de-jornada"
