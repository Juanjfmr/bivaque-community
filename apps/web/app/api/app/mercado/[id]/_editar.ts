import type { SupabaseClient } from "@supabase/supabase-js"
import type { NextRequest, NextResponse } from "next/server"
import type { Database } from "supabase/database.generated"
import {
  conferirNivelParaUpload,
  ehNivelDoisNecessario,
  respostaNivelDois,
} from "../../../../../lib/app-api/nivel-dois"
import {
  clienteDeServicoOuNulo,
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  responder,
} from "../../../../../lib/app-api/rota-do-app"
import { lerEscolha, localizarAnuncio } from "../../../../../lib/geo/anuncio"
import {
  comCapaNova,
  type FotoDaEdicao,
  type FotoGravada,
  FotosMudaram,
  gravarFotosDoDesapego,
} from "../../../../../lib/listings/gravar-fotos"
import { validateListingEdit } from "../../../../../lib/listings/lifecycle"
import {
  detalhesDoRascunho,
  enderecoDoRascunho,
  type ImovelGravado,
  juntarRascunho,
  rascunhoDoBanco,
} from "../../../../../lib/listings/property"
import { MAX_PHOTO_BYTES } from "../../../../../lib/listings/types"
import { validatePropertyDraft } from "../../../../../lib/listings/validation"
import { FalhaDaFoto } from "../../../../../lib/storage/listing-photo"
import {
  cepDoCorpo,
  ehUuid,
  interpretarErroDoBanco,
  lerFotosDoCorpo,
  lerPagamento,
  lerRetiradaEPrazo,
  MENSAGEM_DO_AVO,
  respostaDaLocalizacao,
} from "../_comum"

type Context = { params: Promise<{ id: string }> }
type Cliente = SupabaseClient<Database>

// Editar o próprio anúncio (LAN-F06): desapego edita texto, preço e foto pelo
// `validateListingEdit`; imóvel edita as mesmas colunas que a antiga
// `updatePropertyAction` (listings + property_details) pelo
// `validatePropertyDraft`. A situação não passa por aqui — a guarda
// `listings_guard_status_transition` só aceita a RPC `transition_listing`, e a
// rota própria dela é `/situacao`. O dono vem da sessão, nunca do corpo.

const CAMPOS_OBRIGATORIOS = ["titulo", "bairro", "preco", "categoria", "condicao"]

/** O que a edição relê: o endereço do desapego e o satélite inteiro do imóvel. */
const SELECT_EDITAVEL =
  "id, kind, owner_user_id, locality_id, status, title, description, neighborhood, " +
  "moving_month, localizacao_publica, " +
  "property_details(deal, property_type, rent_cents, condo_fee_cents, iptu_cents, " +
  "sale_price_cents, bedrooms, suites, parking_spots, area_m2, available_from)"

export async function PATCH(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return responder(request, { erro: "corpo-invalido" }, 400)
  }
  const lido = await lerCorpoJson(request, Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 32768)
  if (!lido.ok) return responder(request, { erro: "corpo-invalido" }, lido.status)
  const { id } = await params
  if (!ehUuid(id)) return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
  const corpo = lido.corpo
  const lida = lerFotosDoCorpo(corpo)
  if (!lida.ok) {
    return responder(
      request,
      {
        erro: "foto-invalida",
        ...(lida.mensagem === undefined ? {} : { mensagem: lida.mensagem }),
      },
      400,
    )
  }

  const userId = auth.sessao.usuario.id
  try {
    const client = auth.sessao.cliente
    if (lida.fotos !== undefined) {
      const nivel = await conferirNivelParaUpload(client)
      if (nivel === "nivel") return respostaNivelDois(request)
      if (nivel === "indisponivel") return responder(request, { erro: "escrita-indisponivel" }, 503)
    }
    const existente = await client
      .from("listings")
      .select(SELECT_EDITAVEL)
      .eq("id", id)
      .eq("owner_user_id", userId)
      .maybeSingle()
    if (existente.error) throw existente.error
    if (existente.data === null) return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    if ((existente.data as unknown as { owner_user_id: string }).owner_user_id !== userId)
      return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    const endereco = await client.rpc("read_listing_address", { p_listing_id: id })
    if (endereco.error) throw endereco.error
    const linha = {
      ...(existente.data as unknown as ImovelGravado),
      address: endereco.data,
    } as unknown as ImovelGravado & { kind: string }
    // O tipo vem do banco, nunca do corpo: um corpo de desapego num imóvel (ou o
    // contrário) é recusado pela validação do próprio tipo.
    if (linha.kind === "property") {
      return await editarImovel(request, client, userId, id, linha, corpo, lida.fotos !== undefined)
    }
    if (linha.kind !== "item") return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    return await editarDesapego(request, client, userId, id, linha, corpo, lida)
  } catch (erro) {
    if (ehNivelDoisNecessario(erro)) return respostaNivelDois(request)
    if (erro instanceof FalhaDaFoto) {
      return responder(request, { erro: "falha-na-foto", mensagem: erro.message }, erro.status)
    }
    if (erro instanceof FotosMudaram) {
      return responder(
        request,
        {
          erro: "fotos-mudaram",
          mensagem: "As fotos deste anúncio mudaram. Abra o anúncio de novo e refaça a troca.",
        },
        409,
      )
    }
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

async function editarDesapego(
  request: NextRequest,
  client: Cliente,
  userId: string,
  id: string,
  existente: ImovelGravado,
  corpo: Record<string, unknown>,
  { fotos, soCapa }: Readonly<{ fotos: readonly FotoDaEdicao[] | undefined; soCapa: boolean }>,
): Promise<NextResponse> {
  // Endereço ausente no corpo preserva o que está gravado; presente, vale o
  // que a pessoa escreveu (vazio apaga) — a mesma regra do formulário da web.
  const enderecoBruto = corpo["endereco"]
  if (enderecoBruto !== undefined && enderecoBruto !== null && typeof enderecoBruto !== "string") {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  if (CAMPOS_OBRIGATORIOS.some((campo) => typeof corpo[campo] !== "string")) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const descricao = corpo["descricao"] === undefined ? existente.description : corpo["descricao"]
  if (descricao !== null && typeof descricao !== "string") {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const extras = lerRetiradaEPrazo(corpo)
  if (!extras.ok) {
    return responder(
      request,
      { erro: "dados-invalidos", campo: extras.campo, mensagem: extras.mensagem },
      400,
    )
  }
  const pagamento = lerPagamento(corpo["pagamento"])
  if (!pagamento.ok) {
    return responder(
      request,
      { erro: "dados-invalidos", campo: "pagamento", mensagem: "Escolha a forma de pagamento." },
      400,
    )
  }

  const validacao = validateListingEdit({
    title: String(corpo["titulo"]),
    category: String(corpo["categoria"]),
    priceInput: String(corpo["preco"]),
    condition: String(corpo["condicao"]),
    description: descricao ?? "",
    neighborhood: String(corpo["bairro"]),
    address: typeof enderecoBruto === "string" ? enderecoBruto : (existente.address ?? ""),
  })
  if (!validacao.ok) {
    return responder(request, { erro: "dados-invalidos", campos: validacao.errors }, 400)
  }

  const valor = validacao.value

  // Desapego de Mudança (V1-005): o endereço segue a escolha exato/aproximado. O mês não muda por
  // esta rota. Na escolha aproximada o endereço escrito é descartado e o gravado é limpo: o que a
  // pessoa escolheu não publicar não fica guardado (o banco também recusa uma escrita direta).
  const gravadoDaMudanca = existente as unknown as {
    moving_month?: string | null
    localizacao_publica?: string | null
  }
  const emMudanca = typeof gravadoDaMudanca.moving_month === "string"
  let escolhaDaMudanca: ReturnType<typeof lerEscolha> = "aproximada"
  let cepDaMudanca: string | null = null
  if (emMudanca) {
    escolhaDaMudanca = lerEscolha(
      corpo["localizacaoPublica"] ?? gravadoDaMudanca.localizacao_publica ?? undefined,
    )
    if (escolhaDaMudanca === null) {
      return responder(
        request,
        {
          erro: "dados-invalidos",
          campo: "localizacaoPublica",
          mensagem: "Escolha o local exato ou aproximado.",
        },
        400,
      )
    }
    if (escolhaDaMudanca === "exata") {
      const escrito = typeof enderecoBruto === "string" ? enderecoBruto : (existente.address ?? "")
      const limpo = escrito.trim().replace(/\s+/g, " ")
      if (limpo.length < 3 || limpo.length > 200) {
        return responder(
          request,
          {
            erro: "dados-invalidos",
            campo: "endereco",
            mensagem: "Para mostrar o endereço exato, informe o endereço (até 200 caracteres).",
          },
          400,
        )
      }
    }
    const atual = await client.rpc("get_listing_location", { p_listing_id: id })
    if (atual.error) throw atual.error
    cepDaMudanca = cepDoCorpo(corpo["cep"]) ?? atual.data?.[0]?.cep ?? null
    if (cepDaMudanca === null) {
      return responder(
        request,
        { erro: "dados-invalidos", campo: "cep", mensagem: "Informe o CEP de onde sai a mudança." },
        400,
      )
    }
  }

  // Desapego com CEP (ADR-20261022 §2): opcional, coordenada SEMPRE aproximada
  // (exceto na Mudança, que segue a escolha). Sem CEP no corpo, o gravado
  // continua — o item pode não ter localização.
  const cepDoItem = emMudanca ? cepDaMudanca : cepDoCorpo(corpo["cep"])
  let localizacao: Readonly<{
    cep: string
    latitude: number | null
    longitude: number | null
    localizacaoPublica: string
    bairroDerivado: string | null
  }> | null = null
  if (cepDoItem !== null) {
    const servico = clienteDeServicoOuNulo()
    if (servico === null) return responder(request, { erro: "localizacao-indisponivel" }, 503)
    const localizado = await localizarAnuncio({
      cliente: servico,
      pessoa: userId,
      cepBruto: cepDoItem,
      escolha: emMudanca && escolhaDaMudanca !== null ? escolhaDaMudanca : "aproximada",
      forcarAproximada: !emMudanca,
      cidadeId: existente.locality_id,
    })
    if (!localizado.ok) return respostaDaLocalizacao(request, localizado)
    localizacao = localizado.localizacao
  }

  const escrita = await client
    .from("listings")
    .update({
      title: valor.title,
      description: valor.description,
      price_cents: valor.priceCents,
      category: valor.category,
      condition: valor.condition,
      neighborhood: valor.neighborhood || localizacao?.bairroDerivado || null,
      // Ausente no corpo preserva o gravado; vazio ou nulo apaga.
      ...(extras.retirada === undefined ? {} : { pickup_note: extras.retirada }),
      ...(extras.disponivelAte === undefined ? {} : { available_until: extras.disponivelAte }),
      // Virou doação: o pagamento gravado sai junto, mesmo sem vir no corpo.
      ...(valor.priceCents === 0
        ? { payment_method: null }
        : pagamento.pagamento === undefined
          ? {}
          : { payment_method: pagamento.pagamento }),
      address:
        emMudanca && localizacao !== null
          ? localizacao.localizacaoPublica === "exata"
            ? valor.address
            : null
          : valor.address,
      ...(localizacao === null
        ? {}
        : {
            cep: localizacao.cep,
            latitude: localizacao.latitude,
            longitude: localizacao.longitude,
            localizacao_publica: localizacao.localizacaoPublica,
          }),
    })
    .eq("id", id)
    .eq("owner_user_id", userId)
    .select("id")
    .single()
  if (escrita.error) {
    // 0 rows under owner filter: the listing left (deleted by another tab).
    if (escrita.error.code === "PGRST116") {
      return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    }
    const falha = interpretarErroDoBanco(escrita.error.code, {
      recusado: "Sua conta não pode editar este anúncio.",
      dados: "Revise os dados do anúncio.",
    })
    return responder(request, falha.corpo, falha.status)
  }

  // Sem fotos no corpo, as atuais continuam como estão. Com elas, o conjunto inteiro é trocado de
  // uma vez; a posse do anúncio foi conferida pela sessão acima.
  if (fotos !== undefined) {
    const atuais = await client
      .from("listing_photos")
      .select("id,path,position")
      .eq("listing_id", id)
    if (atuais.error) throw atuais.error
    const gravadas: readonly FotoGravada[] = atuais.data
    await gravarFotosDoDesapego(
      client,
      userId,
      id,
      soCapa ? comCapaNova(fotos, gravadas) : fotos,
      gravadas,
    )
  }
  return responder(request, { anuncio: { id } }, 200)
}

/**
 * Imóvel: mesma sequência da antiga `updatePropertyAction` — `listings` e
 * `property_details` em dois UPDATEs (não há RPC transacional para a edição; a
 * criação é que é atômica). Se o segundo falhar, a rota devolve o erro e não o
 * esconde: a ficha mostra o detalhe antigo, nunca um sucesso inventado.
 */
async function editarImovel(
  request: NextRequest,
  client: Cliente,
  userId: string,
  id: string,
  existente: ImovelGravado,
  corpo: Record<string, unknown>,
  temFoto: boolean,
): Promise<NextResponse> {
  if (temFoto) {
    return responder(
      request,
      { erro: "dados-invalidos", mensagem: "A foto do imóvel não muda por esta rota." },
      400,
    )
  }
  // O dono do imóvel manda o vocabulário do imóvel: sem `title` no corpo, é o
  // formulário de desapego batendo na porta errada — recusa, nunca um "nada a
  // alterar" silencioso.
  if (typeof corpo["title"] !== "string") {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const rascunho = juntarRascunho(rascunhoDoBanco(existente), corpo)
  const validacao = validatePropertyDraft(rascunho)
  if (!validacao.ok) {
    return responder(
      request,
      { erro: "dados-invalidos", campo: validacao.field, mensagem: validacao.message },
      400,
    )
  }

  // O CEP do imóvel não é legível pela sessão (grant por coluna): quem diz o
  // gravado é a função do dono.
  const atual = await client.rpc("get_listing_location", { p_listing_id: id })
  if (atual.error) throw atual.error
  const gravada = atual.data?.[0]
  const cep = cepDoCorpo(corpo["cep"]) ?? gravada?.cep ?? null
  // Imóvel publicado antes do CEP (o "avô"): a PRIMEIRA edição passa a exigir o
  // CEP. Nada de backfill forjado — sem o CEP, a edição não passa.
  if (cep === null) {
    return responder(
      request,
      { erro: "dados-invalidos", campo: "cep", mensagem: MENSAGEM_DO_AVO },
      400,
    )
  }
  const escolha = lerEscolha(
    corpo["localizacaoPublica"] ?? gravada?.localizacao_publica ?? undefined,
  )
  if (escolha === null) {
    return responder(
      request,
      {
        erro: "dados-invalidos",
        campo: "localizacaoPublica",
        mensagem: "Escolha o local exato ou aproximado.",
      },
      400,
    )
  }
  if (escolha === "exata" && (rascunho.address ?? "").trim() === "") {
    return responder(
      request,
      {
        erro: "dados-invalidos",
        campo: "address",
        mensagem: "Para publicar o local exato, informe o endereço.",
      },
      400,
    )
  }

  const servico = clienteDeServicoOuNulo()
  if (servico === null) return responder(request, { erro: "localizacao-indisponivel" }, 503)
  const localizado = await localizarAnuncio({
    cliente: servico,
    pessoa: userId,
    cepBruto: cep,
    escolha,
    forcarAproximada: false,
    cidadeId: existente.locality_id,
  })
  if (!localizado.ok) return respostaDaLocalizacao(request, localizado)
  const localizacao = localizado.localizacao

  const escrita = await client
    .from("listings")
    .update({
      title: rascunho.title.trim(),
      description: rascunho.description.trim() || null,
      neighborhood: rascunho.neighborhood.trim() || localizacao.bairroDerivado,
      // Local aproximado não guarda o endereço: o que não se publica não se vaza.
      address:
        localizacao.localizacaoPublica === "exata" ? enderecoDoRascunho(rascunho.address) : null,
      cep: localizacao.cep,
      latitude: localizacao.latitude,
      longitude: localizacao.longitude,
      localizacao_publica: localizacao.localizacaoPublica,
    })
    .eq("id", id)
    .eq("owner_user_id", userId)
    .select("id")
    .single()
  if (escrita.error) {
    if (escrita.error.code === "PGRST116") {
      return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    }
    const falha = interpretarErroDoBanco(escrita.error.code, {
      recusado: "Sua conta não pode editar este anúncio.",
      dados: "Revise os dados do anúncio.",
    })
    return responder(request, falha.corpo, falha.status)
  }

  const detalhes = await client
    .from("property_details")
    .update(detalhesDoRascunho(rascunho))
    .eq("listing_id", id)
    .select("listing_id")
    .single()
  if (detalhes.error) {
    if (detalhes.error.code === "PGRST116") {
      return responder(request, { erro: "anuncio-nao-encontrado" }, 404)
    }
    const falha = interpretarErroDoBanco(detalhes.error.code, {
      recusado: "Sua conta não pode editar este anúncio.",
      dados: "Revise os dados do anúncio.",
    })
    return responder(request, falha.corpo, falha.status)
  }
  return responder(request, { anuncio: { id } }, 200)
}
