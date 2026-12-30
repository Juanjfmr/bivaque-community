import type { SupabaseClient } from "@supabase/supabase-js"
import type { NextRequest, NextResponse } from "next/server"
import type { Database } from "supabase/database.generated"
import { responder } from "../../../../lib/app-api/rota-do-app"
import type { ResultadoDALocalizacao } from "../../../../lib/geo/anuncio"
import {
  isPaymentMethod,
  MAX_LISTING_PHOTOS,
  type PaymentMethod,
} from "../../../../lib/listings/catalog"
import type { FotoDaEdicao } from "../../../../lib/listings/gravar-fotos"
import { naListaAte } from "../../../../lib/listings/prazo"
import { signPhotoPaths } from "../../../../lib/listings/queries"
import { MAX_PHOTO_BYTES } from "../../../../lib/listings/types"

/**
 * O que as rotas do Mercado compartilham: o formato de id que elas aceitam, a
 * cidade da sessão (a mesma pergunta do F05 — a cidade nunca vem do pedido), o
 * que uma recusa do banco significa e o mapeamento de uma linha de `listings`
 * para o objeto que a tela consome.
 */

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Id no formato que as rotas aceitam. Não é prova de existência. */
export function ehUuid(valor: string | undefined): valor is string {
  return typeof valor === "string" && UUID.test(valor)
}

/**
 * O que o `limite` da query pode ser; `null` é inválido (a rota responde 400).
 * As duas listas do Mercado (a da cidade e a dos salvos) usam a mesma faixa.
 */
export function inteiroNaFaixa(bruto: string | null, min: number, max: number): number | null {
  if (bruto === null || !/^\d+$/.test(bruto)) return null
  const valor = Number(bruto)
  return valor >= min && valor <= max ? valor : null
}

/**
 * Instante do cursor, reescrito antes de entrar no filtro — o mesmo formato para
 * a lista da cidade e para a dos salvos, com os microssegundos preservados.
 */
export function instanteDoCursor(valor: string): string | null {
  const casado = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(\.\d{1,6})?(Z|[+-]00:00)$/.exec(valor)
  if (!casado) return null
  const [, dia, hora, fracao = ""] = casado
  const canonico = `${dia}T${hora}${fracao}Z`
  return Number.isFinite(Date.parse(canonico)) ? canonico : null
}

/**
 * A frase da primeira edição de imóvel publicado antes do CEP (ADR-20261116 §1):
 * o avô continua válido até a pessoa editar, e aí o CEP passa a ser exigido.
 * É a mesma frase na rota e na tela.
 */
export const MENSAGEM_DO_AVO =
  "Este imóvel foi publicado antes do CEP. Informe o CEP para salvar a edição."

/**
 * O que a recusa da localização do anúncio vira na resposta. 429 é o limitador
 * por pessoa com o tempo de espera honesto; o 503 é o provedor fora; o 422 é o
 * CEP que nenhuma fonte conhece. Nenhuma mensagem cita CEP, coordenada ou
 * provedor em log.
 */
export function respostaDaLocalizacao(
  request: NextRequest,
  resultado: Extract<ResultadoDALocalizacao, { ok: false }>,
): NextResponse {
  if (resultado.erro === "cep-invalido") {
    return responder(
      request,
      { erro: "dados-invalidos", campo: "cep", mensagem: "Informe um CEP com oito dígitos." },
      400,
    )
  }
  if (resultado.erro === "cep-nao-encontrado") {
    return responder(
      request,
      { erro: "cep-nao-encontrado", mensagem: "Não encontramos esse CEP. Confira os números." },
      422,
    )
  }
  if (resultado.erro === "limite-de-consultas") {
    const segundos = Math.max(1, Math.ceil((resultado.esperarMs ?? 60_000) / 1000))
    return responder(
      request,
      {
        erro: "limite-de-consultas",
        mensagem: `Muitas consultas de CEP em pouco tempo. Tente de novo em ${Math.ceil(segundos / 60)} min.`,
      },
      429,
      { "retry-after": String(segundos) },
    )
  }
  return responder(
    request,
    {
      erro: "geocodificador-indisponivel",
      mensagem: "Não foi possível localizar o CEP agora. Tente de novo em instantes.",
    },
    503,
  )
}

/**
 * O CEP do corpo: ausente, vazio ou não-texto é `null` (o chamador decide se é
 * erro); texto vale como veio e a normalização é do módulo de localização.
 */
export function cepDoCorpo(valor: unknown): string | null {
  if (typeof valor !== "string") return null
  return valor.trim() === "" ? null : valor
}

/** Data de calendário real no formato `AAAA-MM-DD` (o CHECK do banco é `date`). */
function dataDoDia(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const data = new Date(`${valor}T00:00:00.000Z`)
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(valor)
}

export const RETIRADA_MAX = 120

export type RetiradaEPrazo =
  | Readonly<{
      ok: true
      /** `undefined` = campo ausente (edição preserva; criação fica nula). */
      retirada: string | null | undefined
      disponivelAte: string | null | undefined
    }>
  | Readonly<{ ok: false; campo: "retirada" | "disponivelAte"; mensagem: string }>

/**
 * Observação de retirada (`pickup_note`, até 120 caracteres) e prazo
 * (`available_until`, `AAAA-MM-DD`), os dois opcionais. Criar e editar usam a
 * mesma leitura: `undefined` preserva o gravado, vazio ou nulo apaga, e tipo,
 * tamanho ou data tortos são 400 antes de tocar o banco.
 */
export function lerRetiradaEPrazo(corpo: Record<string, unknown>): RetiradaEPrazo {
  const brutaRetirada = corpo["retirada"]
  let retirada: string | null | undefined
  if (brutaRetirada === undefined) retirada = undefined
  else if (brutaRetirada === null) retirada = null
  else if (typeof brutaRetirada !== "string") {
    return { ok: false, campo: "retirada", mensagem: "Informe a retirada em texto." }
  } else {
    const limpa = brutaRetirada.trim().replace(/\s+/g, " ")
    if (limpa.length > RETIRADA_MAX) {
      return {
        ok: false,
        campo: "retirada",
        mensagem: "A retirada pode ter até 120 caracteres.",
      }
    }
    retirada = limpa === "" ? null : limpa
  }

  const brutoPrazo = corpo["disponivelAte"]
  let disponivelAte: string | null | undefined
  if (brutoPrazo === undefined) disponivelAte = undefined
  else if (brutoPrazo === null) disponivelAte = null
  else if (typeof brutoPrazo !== "string") {
    return {
      ok: false,
      campo: "disponivelAte",
      mensagem: "Informe uma data válida para a disponibilidade.",
    }
  } else {
    const limpo = brutoPrazo.trim()
    if (limpo === "") disponivelAte = null
    else if (!dataDoDia(limpo)) {
      return {
        ok: false,
        campo: "disponivelAte",
        mensagem: "Informe uma data válida para a disponibilidade.",
      }
    } else disponivelAte = limpo
  }

  return { ok: true, retirada, disponivelAte }
}

/** A forma de pagamento do corpo: `undefined` = ausente, vazio ou nulo = "A combinar". */
export function lerPagamento(
  valor: unknown,
): Readonly<{ ok: true; pagamento: PaymentMethod | null | undefined }> | Readonly<{ ok: false }> {
  if (valor === undefined) return { ok: true, pagamento: undefined }
  if (valor === null || valor === "") return { ok: true, pagamento: null }
  return isPaymentMethod(valor) ? { ok: true, pagamento: valor } : { ok: false }
}

/** Retirada, prazo e pagamento como o detalhe e "meus" devolvem. */
export function retiradaEPrazoDoAnuncio(row: AnuncioBruto): {
  retirada: string | null
  disponivelAte: string | null
  naListaAte: string | null
  pagamento: PaymentMethod | null
} {
  const retirada =
    typeof row.pickup_note === "string" && row.pickup_note.trim() !== ""
      ? row.pickup_note.trim()
      : null
  const disponivelAte =
    typeof row.available_until === "string" && dataDoDia(row.available_until)
      ? row.available_until
      : null
  return {
    retirada,
    disponivelAte,
    // O dia em que sai da lista, inclusive para quem nunca informou data.
    naListaAte: naListaAte(row),
    pagamento: isPaymentMethod(row.payment_method) ? row.payment_method : null,
  }
}

/**
 * As fotos do corpo, na ordem em que aparecem (a primeira é a capa): `{id}` é a que já está no
 * anúncio, `{tipo, conteudo}` é a nova. `undefined` é "não mexer". A chave antiga `foto` (uma só)
 * continua aceita e troca a capa sem apagar as outras.
 */
export type FotosDoCorpo =
  | Readonly<{ ok: true; fotos: readonly FotoDaEdicao[] | undefined; soCapa: boolean }>
  | Readonly<{ ok: false; mensagem?: string }>

export function lerFotosDoCorpo(corpo: Record<string, unknown>): FotosDoCorpo {
  const lista = corpo["fotos"]
  if (lista === undefined) {
    const lida = lerFotoDoCorpo(corpo["foto"])
    if ("invalida" in lida) return { ok: false }
    if (lida.foto === null) return { ok: true, fotos: undefined, soCapa: false }
    return { ok: true, fotos: [{ nova: lida.foto }], soCapa: true }
  }
  if (!Array.isArray(lista)) return { ok: false }
  if (lista.length > MAX_LISTING_PHOTOS) {
    return { ok: false, mensagem: `Cabem ${MAX_LISTING_PHOTOS} fotos no anúncio.` }
  }
  const fotos: FotoDaEdicao[] = []
  const vistas = new Set<string>()
  for (const item of lista as unknown[]) {
    const id = item !== null && typeof item === "object" ? (item as { id?: unknown }).id : undefined
    if (id !== undefined) {
      if (typeof id !== "string" || !ehUuid(id) || vistas.has(id)) return { ok: false }
      vistas.add(id)
      fotos.push({ id })
      continue
    }
    const lida = lerFotoDoCorpo(item)
    if ("invalida" in lida || lida.foto === null) return { ok: false }
    fotos.push({ nova: lida.foto })
  }
  return { ok: true, fotos, soCapa: false }
}

/**
 * A foto do corpo, no formato combinado com o app (`{tipo, conteudo}` base64).
 * `null` é "sem foto"; `"invalida"` é recusa da rota (400) antes de tocar o
 * banco. Criar e editar usam a mesma leitura — um formato, duas jornadas.
 */
export function lerFotoDoCorpo(
  valor: unknown,
): { readonly foto: File | null } | { readonly invalida: true } {
  if (valor === null || valor === undefined) return { foto: null }
  if (typeof valor !== "object" || Array.isArray(valor)) return { invalida: true }
  const corpo = valor as Record<string, unknown>
  const tipo = corpo["tipo"]
  const conteudo = corpo["conteudo"]
  if (
    typeof tipo !== "string" ||
    !["image/jpeg", "image/png", "image/webp"].includes(tipo) ||
    typeof conteudo !== "string" ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(conteudo) ||
    conteudo.length % 4 !== 0
  ) {
    return { invalida: true }
  }
  const bytes = Buffer.from(conteudo, "base64")
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_PHOTO_BYTES) return { invalida: true }
  return { foto: new File([bytes], "foto", { type: tipo }) }
}

/**
 * O que uma recusa do banco significa para a rota. A mensagem do Postgres nunca
 * vai para a pessoa (é técnica, em inglês, e às vezes cita a política).
 *
 * - `42501` é RLS/permissão: recusa;
 * - `22023` é argumento inválido do Postgres: dado inválido;
 * - o resto é indisponibilidade.
 */
export type ErroDoBanco = Readonly<{
  status: 400 | 403 | 503
  corpo: Readonly<Record<string, unknown>>
}>

export function interpretarErroDoBanco(
  codigo: string | undefined,
  mensagens: Readonly<{ recusado: string; dados: string }>,
): ErroDoBanco {
  if (codigo === "42501") {
    return { status: 403, corpo: { erro: "recusado", mensagem: mensagens.recusado } }
  }
  if (codigo === "22023") {
    return { status: 400, corpo: { erro: "dados-invalidos", mensagem: mensagens.dados } }
  }
  return { status: 503, corpo: { erro: "escrita-indisponivel" } }
}

// Colunas que as telas do Mercado mostram. `property_details!inner` não é usado
// aqui: o `tipo` alterna entre item e imóvel, e um item legítimo não tem o
// satélite — o embed é left join e a ausência vira `null`, nunca um erro.
export const SELECT_ANUNCIO =
  "id, kind, title, description, price_cents, neighborhood, condition, category, " +
  "status, created_at, owner_user_id, localizacao_publica, moving_month, " +
  "pickup_note, available_until, payment_method, updated_at, " +
  "localities(city_name), " +
  "property_details(deal, property_type, bedrooms, area_m2, condo_fee_cents, rent_cents, sale_price_cents), " +
  "listing_photos(id, path, position)"

// A lista de IMÓVEIS (RUN-171): `!inner` porque filtro no satélite tem que
// restringir o pai. Sem ele o PostgREST filtra só o embed e a lista devolve
// imóvel fora do critério — a mesma razão do `SELECT` de `queries.ts` na web.
export const SELECT_IMOVEL = SELECT_ANUNCIO.replace("property_details(", "property_details!inner(")

/**
 * A capa de cada anúncio: a primeira foto por posição, assinada pela sessão
 * com a mesma URL curta do Mercado. Anúncio sem foto ou cuja assinatura falhou
 * fica `null`; a falha da leitura em si sobe para a rota decidir.
 */
export async function fotosDeCapa(
  client: SupabaseClient<Database>,
  rows: readonly {
    id: string
    listing_photos?: readonly { path: string; position: number }[] | null
  }[],
): Promise<Map<string, string | null>> {
  const primeiraFoto = new Map<string, string>()
  for (const row of rows) {
    const fotos = [...(row.listing_photos ?? [])].sort((a, b) => a.position - b.position)
    const primeira = fotos[0]
    if (primeira !== undefined) primeiraFoto.set(row.id, primeira.path)
  }
  const fotos = new Map<string, string | null>()
  if (primeiraFoto.size === 0) return fotos
  const assinadas = await signPhotoPaths(client, Array.from(primeiraFoto.values()))
  for (const [id, path] of primeiraFoto) fotos.set(id, assinadas.get(path) ?? null)
  return fotos
}

export interface AnuncioBruto {
  id: string
  kind: "item" | "property"
  title: string
  description: string | null
  price_cents: number | null
  neighborhood: string | null
  condition: string | null
  category: string | null
  status: string
  created_at: string
  owner_user_id: string
  /** A escolha do anunciante (RUN-175); nulo no anúncio sem CEP. */
  localizacao_publica: string | null
  /** Mês previsto da mudança, MM/AAAA (V1-005); nulo fora da coleção Mudança. */
  moving_month: string | null
  /** Observação de retirada (até 120 caracteres); nulo é "a combinar". */
  pickup_note: string | null
  /** Último dia de disponibilidade, AAAA-MM-DD; nulo vale 30 dias da criação. */
  available_until: string | null
  /** Forma de pagamento, da lista fechada; nulo é "a combinar". */
  payment_method: string | null
  /** Última escrita do dono (ou da moderação): há quanto tempo o anúncio está parado. */
  updated_at: string
  localities: { city_name: string } | null
  property_details: {
    deal: "rent" | "sale"
    property_type: string
    bedrooms: number | null
    area_m2: number | null
    condo_fee_cents: number | null
    rent_cents: number | null
    sale_price_cents: number | null
  } | null
  listing_photos: { id: string; path: string; position: number }[] | null
}

export interface AnuncioDaLista {
  id: string
  tipo: "item" | "property"
  titulo: string
  descricao: string | null
  precoCents: number | null
  deal: "rent" | "sale" | null
  bairro: string | null
  cidade: string
  /** `exata` mostra o endereço publicado; `aproximada` (ou nulo) mostra bairro · cidade. */
  localizacaoPublica: "exata" | "aproximada" | null
  status: string
  /** Mês previsto da mudança, MM/AAAA. Nunca há dia; nulo fora da coleção Mudança. */
  mesDaMudanca: string | null
  condicao: string | null
  categoria: string | null
  quartos: number | null
  tipoImovel: string | null
  areaM2: number | null
  condoFeeCents: number | null
  criadoEm: string
}

/**
 * O preço que a tela mostra. Para item é `listings.price_cents`; para imóvel o
 * preço mora no satélite (`rent_cents` ou `sale_price_cents`, conforme o `deal`)
 * e `listings.price_cents` fica NULL — o valor presente em `price_cents` vence,
 * seja qual for o satélite.
 */
export function precoEfetivo(row: AnuncioBruto): number | null {
  if (row.price_cents !== null) return row.price_cents
  const detalhes = row.property_details
  if (detalhes === null) return null
  if (detalhes.deal === "rent") return detalhes.rent_cents
  if (detalhes.deal === "sale") return detalhes.sale_price_cents
  return null
}

/**
 * O mês da mudança como a tela o mostra. O banco só guarda `MM/AAAA`; qualquer outro formato
 * (que o CHECK não deixa entrar) vira ausência em vez de ser repassado como veio.
 */
export function lerMesDaMudanca(valor: string | null | undefined): string | null {
  return typeof valor === "string" && MES_DA_MUDANCA.test(valor) ? valor : null
}

/** `MM/AAAA`, mês de 01 a 12. O dia não existe em lugar nenhum. */
export const MES_DA_MUDANCA = /^(0[1-9]|1[0-2])\/[0-9]{4}$/

/**
 * Os meses que a Mudança aceita, do corrente (fuso de Brasília, o do banco) a 24 meses à frente.
 * O banco é a barreira (22023); a rota usa a mesma conta para recusar antes e para a coleção
 * esconder o anúncio cujo mês já passou.
 */
export function mesesDaMudanca(agora: Date = new Date()): readonly string[] {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(agora)
  const ano = Number(partes.find((parte) => parte.type === "year")?.value)
  const mes = Number(partes.find((parte) => parte.type === "month")?.value)
  const meses: string[] = []
  for (let passo = 0; passo <= 24; passo += 1) {
    const indice = ano * 12 + (mes - 1) + passo
    const m = (indice % 12) + 1
    meses.push(`${String(m).padStart(2, "0")}/${Math.floor(indice / 12)}`)
  }
  return meses
}

/** A linha do banco nos campos que a lista e o detalhe têm em comum. */
export function baseDoAnuncio(row: AnuncioBruto): AnuncioDaLista {
  const detalhes = row.property_details
  return {
    id: row.id,
    tipo: row.kind,
    titulo: row.title,
    descricao: row.description,
    precoCents: precoEfetivo(row),
    deal: detalhes?.deal ?? null,
    bairro: row.neighborhood,
    cidade: row.localities?.city_name ?? "",
    localizacaoPublica:
      row.localizacao_publica === "exata" || row.localizacao_publica === "aproximada"
        ? row.localizacao_publica
        : null,
    status: row.status,
    mesDaMudanca: lerMesDaMudanca(row.moving_month),
    condicao: row.condition,
    categoria: row.category,
    quartos: detalhes?.bedrooms ?? null,
    tipoImovel: detalhes?.property_type ?? null,
    areaM2: detalhes?.area_m2 ?? null,
    condoFeeCents: detalhes?.condo_fee_cents ?? null,
    criadoEm: row.created_at,
  }
}
