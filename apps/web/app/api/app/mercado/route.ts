import type { NextRequest, NextResponse } from "next/server"
import { exigirSessao, opcoesDoApp, responder } from "../../../../lib/app-api/rota-do-app"
import { isListingCategory } from "../../../../lib/listings/catalog"
import { signPhotoPaths } from "../../../../lib/listings/queries"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"
import { log } from "../../../../lib/logger"
import { padraoDoTermo } from "../../../../lib/search/params"
import {
  type AnuncioBruto,
  baseDoAnuncio,
  ehUuid,
  instanteDoCursor,
  inteiroNaFaixa,
  MES_DA_MUDANCA,
  mesesDaMudanca,
  SELECT_ANUNCIO,
  SELECT_IMOVEL,
} from "./_comum"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export { criarDesapego as POST } from "./_criar"

const LIMITE_PADRAO = 20
const LIMITE_MAXIMO = 50

type Ordem = "recent" | "price_asc" | "price_desc"
type Negocio = "rent" | "sale"
type Condicao = "new" | "used"

interface Filtros {
  tipo: "item" | "property"
  ordem: Ordem
  q: string | null
  bairro: string | null
  negocio: Negocio | null
  quartos: number | null
  valorMaxCents: number | null
  precoMinCents: number | null
  precoMaxCents: number | null
  /** Filtros do desapego: categorias e condições somam com OU dentro do próprio filtro. */
  categorias: readonly string[]
  condicoes: readonly Condicao[]
  /** Só doação: `price_cents = 0` (a coluna é sempre não negativa). */
  doacao: boolean
  tipoImovel: "apartment" | "house" | null
  /** Coleção Mudança (V1-005): só desapegos com mês previsto; `mes` restringe a um mês. */
  mudanca: boolean
  mes: string | null
  limite: number
  cursor: { campo: string; id: string } | null
}

/**
 * Centavos de um valor em reais; o pedido exige inteiro estritamente positivo.
 */
function valorMaxEmCentavos(bruto: string | null): number | null {
  if (bruto === null || !/^\d+$/.test(bruto)) return null
  const reais = Number(bruto)
  return Number.isSafeInteger(reais) && reais > 0 ? reais * 100 : null
}

/**
 * Texto de filtro (`q`, `bairro`): vazio é "sem filtro", acima do teto é pedido
 * inválido. `undefined` é inválido — não se confunde com ausência de critério.
 */
function textoDeBusca(bruto: string | null, teto: number): string | null | undefined {
  if (bruto === null) return null
  const valor = bruto.trim()
  if (valor === "") return null
  return valor.length <= teto ? valor : undefined
}

/** Centavos já na unidade do banco (`preco_min`/`preco_max` do desapego). */
function centavos(bruto: string | null): number | null {
  if (bruto === null || !/^\d+$/.test(bruto)) return null
  const valor = Number(bruto)
  return Number.isSafeInteger(valor) ? valor : null
}

/** Lê e valida a query. `null` é "inválido" — a rota responde 400. */
function lerFiltros(url: URL): Filtros | null {
  const params = url.searchParams
  const tipo = params.get("tipo")
  if (tipo !== "item" && tipo !== "property") return null

  // A coleção Mudança é de desapego e o mês só existe nela: `mes` sem `colecao=mudanca`, ou a
  // coleção num imóvel, é pedido contraditório (400). O mês é MM/AAAA e nada além (sem dia).
  const colecao = params.get("colecao")
  if (colecao !== null && colecao !== "mudanca") return null
  const mudanca = colecao === "mudanca"
  if (mudanca && tipo !== "item") return null
  const mes = params.get("mes")
  if (mes !== null && (!mudanca || !MES_DA_MUDANCA.test(mes))) return null

  const brutoOrdem = params.get("ordem")
  const ordem: Ordem = brutoOrdem === null ? "recent" : (brutoOrdem as Ordem)
  if (ordem !== "recent" && ordem !== "price_asc" && ordem !== "price_desc") return null
  // A web nunca ordenou Moradia por preço (`searchProperties` ordena por data) e
  // o preço do imóvel está no satélite, em duas colunas: com `ordem` de preço a
  // aba mentiria. O desapego tem `price_cents` e mantém a ordenação.
  if (tipo === "property" && ordem !== "recent") return null

  // A busca é a mesma das duas abas; o teto do bairro é o da coluna do alerta.
  const q = textoDeBusca(params.get("q"), 120)
  const bairro = textoDeBusca(params.get("bairro"), 80)
  if (q === undefined || bairro === undefined) return null

  // Filtros de imóvel só existem com `tipo=property`; presentes com `tipo=item`
  // é pedido contraditório, recusado antes de tocar o banco. A faixa de preço do
  // desapego (`preco_min`/`preco_max`, em centavos) é o inverso: só com item.
  const temQuartos = params.get("quartos")
  const temValorMax = params.get("valor_max")
  const temTipoImovel = params.get("tipo_imovel")
  const temNegocio = params.get("tipo_negocio")
  const temPrecoMin = params.get("preco_min")
  const temPrecoMax = params.get("preco_max")
  const temCategoria = params.get("categoria")
  const temCondicao = params.get("condicao")
  const temDoacao = params.get("doacao")
  if (tipo === "item") {
    if (
      temQuartos !== null ||
      temValorMax !== null ||
      temTipoImovel !== null ||
      temNegocio !== null
    ) {
      return null
    }
  } else if (
    temPrecoMin !== null ||
    temPrecoMax !== null ||
    temCategoria !== null ||
    temCondicao !== null ||
    temDoacao !== null
  ) {
    return null
  }

  // Categoria e condição do desapego: chaves fechadas (o mesmo catálogo da
  // criação); valor fora da lista ou o filtro na aba de imóvel é 400.
  const categorias: string[] = []
  for (const bruta of params.getAll("categoria")) {
    if (!isListingCategory(bruta)) return null
    if (!categorias.includes(bruta)) categorias.push(bruta)
  }
  const condicoes: Condicao[] = []
  for (const bruta of params.getAll("condicao")) {
    if (bruta !== "new" && bruta !== "used") return null
    if (!condicoes.includes(bruta)) condicoes.push(bruta)
  }
  if (temDoacao !== null && temDoacao !== "1") return null
  const doacao = temDoacao === "1"

  const quartos = temQuartos === null ? null : inteiroNaFaixa(temQuartos, 0, 10)
  if (temQuartos !== null && quartos === null) return null

  const brutoValor = params.get("valor_max")
  let valorMaxCents: number | null = null
  if (brutoValor !== null) {
    valorMaxCents = valorMaxEmCentavos(brutoValor)
    if (valorMaxCents === null) return null
  }

  const precoMinCents = temPrecoMin === null ? null : centavos(temPrecoMin)
  const precoMaxCents = temPrecoMax === null ? null : centavos(temPrecoMax)
  if (precoMinCents === null && temPrecoMin !== null) return null
  if (precoMaxCents === null && temPrecoMax !== null) return null

  let tipoImovel: "apartment" | "house" | null = null
  if (temTipoImovel !== null) {
    if (temTipoImovel === "apartamento") tipoImovel = "apartment"
    else if (temTipoImovel === "casa") tipoImovel = "house"
    else return null
  }

  let negocio: Negocio | null = null
  if (temNegocio !== null) {
    if (temNegocio === "rent" || temNegocio === "sale") negocio = temNegocio
    else return null
  }

  const brutoLimite = params.get("limite")
  const limite =
    brutoLimite === null ? LIMITE_PADRAO : inteiroNaFaixa(brutoLimite, 1, LIMITE_MAXIMO)
  if (limite === null) return null

  const brutoCursor = params.get("depois")
  let cursor: { campo: string; id: string } | null = null
  if (brutoCursor !== null) {
    const separador = brutoCursor.lastIndexOf("|")
    if (separador <= 0) return null
    const campo = brutoCursor.slice(0, separador)
    const id = brutoCursor.slice(separador + 1)
    if (!ehUuid(id)) return null
    if (ordem === "recent") {
      const instante = instanteDoCursor(campo)
      if (instante === null) return null
      cursor = { campo: instante, id }
    } else {
      // O cursor de preço carrega os centavos; só o formato do servidor passa.
      if (!/^\d+$/.test(campo)) return null
      cursor = { campo, id }
    }
  }

  return {
    tipo,
    ordem,
    q,
    bairro,
    negocio,
    quartos,
    valorMaxCents,
    precoMinCents,
    precoMaxCents,
    categorias,
    condicoes,
    doacao,
    tipoImovel,
    mudanca,
    mes,
    limite,
    cursor,
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const filtros = lerFiltros(new URL(request.url))
  if (filtros === null) return responder(request, { erro: "corpo-invalido" }, 400)
  const userId = auth.sessao.usuario.id
  try {
    const client = auth.sessao.cliente
    const cidade = await cidadeDaSessao(client, userId)
    if (cidade === null) {
      return responder(request, { anuncios: [], proximo: null, cidade: null }, 200)
    }

    let query = client
      .from("listings")
      // `!inner` no imóvel: o filtro do satélite tem que excluir o pai, não só
      // o embed (o furo silencioso do F06 — ver SELECT_IMOVEL em _comum.ts).
      .select(filtros.tipo === "property" ? SELECT_IMOVEL : SELECT_ANUNCIO)
      .eq("kind", filtros.tipo)
      .eq("status", "active")
      .eq("locality_id", cidade.id)

    // Busca e bairro, como a web: `ilike` no título e no bairro — a descrição
    // não entra (não é filtro da prancha).
    // O termo é literal: `%`, `_` e `\\` escapados e `*` fora (a mesma regra da busca geral),
    // senão "50%" ou "*" viram curinga e a lista mostra o que a pessoa não buscou.
    if (filtros.q !== null) query = query.ilike("title", padraoDoTermo(filtros.q))
    if (filtros.bairro !== null) query = query.ilike("neighborhood", padraoDoTermo(filtros.bairro))
    if (filtros.quartos !== null && filtros.quartos > 0) {
      query = query.gte("property_details.bedrooms", filtros.quartos)
    }
    if (filtros.tipoImovel !== null) {
      query = query.eq("property_details.property_type", filtros.tipoImovel)
    }
    if (filtros.negocio !== null) query = query.eq("property_details.deal", filtros.negocio)
    // O preço do imóvel mora no satélite, na coluna do negócio — a mesma regra
    // de `searchProperties` (lib/listings/queries.ts:143). Sem `deal` no pedido
    // o teto vale para o aluguel. O desapego usa `price_cents`, que é dele.
    if (filtros.valorMaxCents !== null) {
      const coluna = filtros.negocio === "sale" ? "sale_price_cents" : "rent_cents"
      query = query.lte(`property_details.${coluna}`, filtros.valorMaxCents)
    }
    // Coleção Mudança: só o mês corrente em diante (o anúncio cujo mês passou sai da coleção, sem
    // sair do banco). Com `mes`, só aquele mês; um mês fora da janela volta vazio, nunca erro.
    if (filtros.mudanca) {
      const janela = mesesDaMudanca()
      query =
        filtros.mes === null
          ? query.in("moving_month", [...janela])
          : query.in("moving_month", janela.includes(filtros.mes) ? [filtros.mes] : [])
    }
    if (filtros.precoMinCents !== null) query = query.gte("price_cents", filtros.precoMinCents)
    if (filtros.precoMaxCents !== null) query = query.lte("price_cents", filtros.precoMaxCents)
    // Filtros do desapego: aplicados no banco, antes da ordem e do cursor.
    if (filtros.categorias.length > 0) query = query.in("category", [...filtros.categorias])
    if (filtros.condicoes.length > 0) query = query.in("condition", [...filtros.condicoes])
    if (filtros.doacao) query = query.eq("price_cents", 0)

    if (filtros.ordem === "recent") {
      query = query.order("created_at", { ascending: false }).order("id", { ascending: false })
      if (filtros.cursor !== null) {
        query = query.or(
          `created_at.lt."${filtros.cursor.campo}",and(created_at.eq."${filtros.cursor.campo}",id.lt.${filtros.cursor.id})`,
        )
      }
    } else {
      // Sem preço não há ordenação por preço; nulos ficam fora (ver nota no ADR).
      query = query
        .not("price_cents", "is", null)
        .order("price_cents", { ascending: filtros.ordem === "price_asc" })
        .order("id", { ascending: false })
      if (filtros.cursor !== null) {
        const op = filtros.ordem === "price_asc" ? "gt" : "lt"
        query = query.or(
          `price_cents.${op}.${filtros.cursor.campo},and(price_cents.eq.${filtros.cursor.campo},id.lt.${filtros.cursor.id})`,
        )
      }
    }

    const result = await query.limit(filtros.limite)
    if (result.error) throw result.error

    const rows = (result.data ?? []) as unknown as AnuncioBruto[]
    // O marcador de cada cartão vem em UMA leitura da própria tabela por página
    // (sem N+1): a RLS de `listing_saves` já limita às linhas desta pessoa.
    const salvosPorId = new Set<string>()
    if (rows.length > 0) {
      const salvos = await client
        .from("listing_saves")
        .select("listing_id")
        .in(
          "listing_id",
          rows.map((row) => row.id),
        )
      if (salvos.error) throw salvos.error
      for (const linha of salvos.data ?? []) salvosPorId.add(linha.listing_id)
    }
    // A primeira foto de cada anúncio vira a capa; sem assinar, nenhum caminho
    // cru do bucket sai da rota.
    const primeiraFoto = new Map<string, string>()
    for (const row of rows) {
      const fotos = [...(row.listing_photos ?? [])].sort((a, b) => a.position - b.position)
      const primeira = fotos[0]
      if (primeira !== undefined) primeiraFoto.set(row.id, primeira.path)
    }
    const assinadas = await signPhotoPaths(client, Array.from(primeiraFoto.values()))

    const anuncios = rows.map((row) => {
      const path = primeiraFoto.get(row.id)
      return {
        ...baseDoAnuncio(row),
        foto: path === undefined ? null : (assinadas.get(path) ?? null),
        salvo: salvosPorId.has(row.id),
      }
    })

    let proximo: string | null = null
    if (rows.length === filtros.limite) {
      const ultimo = rows.at(-1)
      if (ultimo !== undefined) {
        proximo =
          filtros.ordem === "recent"
            ? `${ultimo.created_at}|${ultimo.id}`
            : `${ultimo.price_cents}|${ultimo.id}`
      }
    }

    return responder(request, { cidade: cidade.nome, proximo, anuncios }, 200)
  } catch (error) {
    log.error("app mercado: list failed", {
      error: error instanceof Error ? error.message : "unknown",
      userId,
    })
    return responder(request, { erro: "leitura-indisponivel" }, 503)
  }
}

export function OPTIONS(request: NextRequest): NextResponse {
  return opcoesDoApp(request)
}
