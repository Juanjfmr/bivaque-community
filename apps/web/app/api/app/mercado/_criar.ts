import type { NextRequest, NextResponse } from "next/server"
import { ehNivelDoisNecessario, respostaNivelDois } from "../../../../lib/app-api/nivel-dois"
import {
  clienteDeServicoOuNulo,
  conferirEscrita,
  exigirSessao,
  lerCorpoJson,
  responder,
  type SessaoAutenticada,
} from "../../../../lib/app-api/rota-do-app"
import { lerEscolha, localizarAnuncio } from "../../../../lib/geo/anuncio"
import { lerNovoDesapego } from "../../../../lib/listings/create"
import { gravarFotosDoDesapego } from "../../../../lib/listings/gravar-fotos"
import {
  anuncioDoRascunho,
  detalhesDoRascunho,
  enderecoDoRascunho,
  lerRascunhoDoImovel,
} from "../../../../lib/listings/property"
import { MAX_PHOTO_BYTES } from "../../../../lib/listings/types"
import { validatePropertyDraft } from "../../../../lib/listings/validation"
import { cidadeDaSessao } from "../../../../lib/locality/cidade-da-sessao"
import { FalhaDaFoto } from "../../../../lib/storage/listing-photo"
import {
  cepDoCorpo,
  ehUuid,
  interpretarErroDoBanco,
  lerFotosDoCorpo,
  lerPagamento,
  lerRetiradaEPrazo,
  respostaDaLocalizacao,
} from "./_comum"
import { lerMudanca } from "./_mudanca"

/** Chave de envio estável no rascunho: repetir após falha não cria outro anúncio. */
export async function criarDesapego(request: NextRequest): Promise<NextResponse> {
  const auth = await exigirSessao(request)
  if (!auth.ok) return auth.resposta
  const porta = conferirEscrita(request, auth.sessao.via)
  if (porta !== "ok") return responder(request, { erro: porta }, 403)
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return responder(request, { erro: "corpo-invalido" }, 400)
  }
  const lido = await lerCorpoJson(request, Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 32768)
  if (!lido.ok) return responder(request, { erro: "corpo-invalido" }, 400)
  const corpo = lido.corpo
  let nivel: number | null
  try {
    const resultado = await auth.sessao.cliente.rpc("my_access_level")
    if (resultado.error) return responder(request, { erro: "escrita-indisponivel" }, 503)
    nivel = resultado.data
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
  if (nivel !== 0 && nivel !== 1 && nivel !== 2)
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  if (nivel < 2) return respostaNivelDois(request)
  // `kind` ausente é desapego: o app do desapego já chamava esta rota sem ele.
  const tipo = corpo["kind"] ?? "item"
  if (tipo === "property") return criarImovel(request, auth.sessao, corpo)
  if (tipo !== "item") return responder(request, { erro: "dados-invalidos" }, 400)
  const id = corpo["chave"]
  if (typeof id !== "string" || !ehUuid(id)) {
    return responder(request, { erro: "dados-invalidos" }, 400)
  }
  const lida = lerFotosDoCorpo(corpo)
  // Anúncio novo não tem foto gravada para citar.
  if (!lida.ok || lida.fotos?.some((foto) => "id" in foto)) {
    const mensagem = lida.ok ? undefined : lida.mensagem
    return responder(
      request,
      { erro: "foto-invalida", ...(mensagem === undefined ? {} : { mensagem }) },
      400,
    )
  }
  const fotos = lida.fotos ?? []
  const pagamento = lerPagamento(corpo["pagamento"])
  if (!pagamento.ok) {
    return responder(
      request,
      { erro: "dados-invalidos", campo: "pagamento", mensagem: "Escolha a forma de pagamento." },
      400,
    )
  }
  try {
    const client = auth.sessao.cliente
    const userId = auth.sessao.usuario.id
    const cidade = await cidadeDaSessao(client, userId)
    if (!cidade) return responder(request, { erro: "sem-cidade" }, 403)
    const dados = lerNovoDesapego(corpo, cidade.id, fotos.length)
    if (!dados) return responder(request, { erro: "dados-invalidos" }, 400)
    const extras = lerRetiradaEPrazo(corpo)
    if (!extras.ok) {
      return responder(
        request,
        { erro: "dados-invalidos", campo: extras.campo, mensagem: extras.mensagem },
        400,
      )
    }

    // Desapego de Mudança (V1-005): mês previsto MM/AAAA e o endereço pela escolha exato/aproximado.
    // É o único desapego que oferece local exato; o CEP passa a ser obrigatório.
    const mudanca = lerMudanca(corpo)
    if (mudanca.tipo === "invalida") {
      return responder(
        request,
        { erro: "dados-invalidos", campo: mudanca.campo, mensagem: mudanca.mensagem },
        400,
      )
    }
    const emMudanca = mudanca.tipo === "mudanca"

    // Desapego com CEP (ADR-20261022 §2): opcional, e a coordenada é SEMPRE
    // aproximada — não há oferta de local exato do item (exceto na Mudança).
    const cepDoDesapego = mudanca.tipo === "mudanca" ? mudanca.cep : cepDoCorpo(corpo["cep"])
    let localizacao: Readonly<{
      cep: string
      latitude: number | null
      longitude: number | null
      localizacaoPublica: string
      bairroDerivado: string | null
    }> | null = null
    if (cepDoDesapego !== null) {
      const servico = clienteDeServicoOuNulo()
      if (servico === null) {
        return responder(request, { erro: "localizacao-indisponivel" }, 503)
      }
      const localizado = await localizarAnuncio({
        cliente: servico,
        pessoa: userId,
        cepBruto: cepDoDesapego,
        escolha: mudanca.tipo === "mudanca" ? mudanca.escolha : "aproximada",
        forcarAproximada: !emMudanca,
        cidadeId: cidade.id,
      })
      if (!localizado.ok) return respostaDaLocalizacao(request, localizado)
      localizacao = localizado.localizacao
    }

    const existente = await client
      .from("listings")
      .select("id,status,locality_id,kind")
      .eq("id", id)
      .eq("owner_user_id", userId)
      .maybeSingle()
    if (existente.error) throw existente.error
    if (
      existente.data &&
      (existente.data.locality_id !== cidade.id || existente.data.kind !== "item")
    ) {
      return responder(request, { erro: "nao-encontrado" }, 404)
    }
    if (existente.data?.status === "active") {
      // A chave já foi publicada: o servidor não regrava os dados novos e
      // marca a repetição para o cliente decidir se foi o mesmo envio perdido.
      return responder(request, { anuncio: { id: existente.data.id }, jaExistia: true }, 200)
    }
    if (existente.data && existente.data.status !== "draft") {
      return responder(request, { erro: "estado-invalido" }, 409)
    }
    const payload = {
      title: dados.title,
      description: dados.description,
      neighborhood: dados.neighborhood || localizacao?.bairroDerivado || null,
      price_cents: dados.priceCents,
      category: dados.category,
      condition: dados.condition,
      pickup_note: extras.retirada ?? null,
      available_until: extras.disponivelAte ?? null,
      // Doação não tem pagamento, mesmo que o corpo traga um.
      payment_method: dados.priceCents === 0 ? null : (pagamento.pagamento ?? null),
      ...(localizacao === null
        ? {}
        : {
            cep: localizacao.cep,
            latitude: localizacao.latitude,
            longitude: localizacao.longitude,
            localizacao_publica: localizacao.localizacaoPublica,
          }),
      ...(mudanca.tipo === "mudanca" && localizacao !== null
        ? {
            moving_month: mudanca.mes,
            // O endereço só é guardado na escolha exata. Sem coordenada o servidor força a
            // aproximada, e aí o endereço escrito também não é guardado.
            address: localizacao.localizacaoPublica === "exata" ? mudanca.endereco : null,
          }
        : {}),
    }
    const escrita = existente.data
      ? await client
          .from("listings")
          .update(payload)
          .eq("id", id)
          .eq("owner_user_id", userId)
          .select("id")
          .single()
      : await client
          .from("listings")
          .insert({
            ...payload,
            id,
            kind: "item",
            status: "draft",
            owner_user_id: userId,
            locality_id: cidade.id,
          })
          .select("id")
          .single()
    if (escrita.error) {
      if (ehNivelDoisNecessario(escrita.error)) return respostaNivelDois(request)
      // Uma chave que já pertence a outra pessoa não pode ser usada para gravar.
      if (escrita.error.code === "23505") return responder(request, { erro: "nao-encontrado" }, 404)
      const falha = interpretarErroDoBanco(escrita.error.code, {
        recusado: "Sua conta não pode anunciar nesta cidade.",
        dados: "Revise os dados do anúncio.",
      })
      return responder(request, falha.corpo, falha.status)
    }
    if (!escrita.data) throw new Error("write without result")
    // Rascunho de uma tentativa anterior pode já ter fotos: o conjunto deste envio as substitui.
    if (fotos.length > 0 || existente.data) {
      const atuais = await client
        .from("listing_photos")
        .select("id,path,position")
        .eq("listing_id", id)
      if (atuais.error) throw atuais.error
      if (fotos.length > 0 || atuais.data.length > 0) {
        await gravarFotosDoDesapego(client, userId, id, fotos, atuais.data)
      }
    }
    // A guarda listings_guard_status_transition recusa UPDATE direto da situação
    // (42501): publicar é transição de servidor, pela única via autorizada.
    const publicado = await client.rpc("transition_listing", {
      p_listing_id: id,
      p_action: "publish",
    })
    if (publicado.error) throw publicado.error
    return responder(request, { anuncio: { id } }, 201)
  } catch (erro) {
    if (ehNivelDoisNecessario(erro)) return respostaNivelDois(request)
    if (erro instanceof FalhaDaFoto) {
      return responder(request, { erro: "falha-na-foto", mensagem: erro.message }, erro.status)
    }
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}

/**
 * Imóvel (kind property): a RPC transacional `create_property_listing` cria
 * `listings` e `property_details` juntos, com o dono vindo de `auth.uid()` — o
 * mesmo ciclo da antiga action da web. Nasce publicado, como o desapego.
 *
 * shortcut: sem chave idempotente, porque a RPC é quem gera o id; repetir
 * depois de uma resposta perdida cria outro imóvel (a action da web tinha a
 * mesma limitação). Quando isso doer, a chave vira uma coluna própria.
 */
async function criarImovel(
  request: NextRequest,
  sessao: SessaoAutenticada,
  corpo: Record<string, unknown>,
): Promise<NextResponse> {
  // A foto do imóvel tem fluxo próprio na web (uma por chamada); aqui ela não
  // entra calada num corpo que ninguém lê.
  if (corpo["foto"] !== undefined && corpo["foto"] !== null) {
    return responder(request, { erro: "foto-invalida" }, 400)
  }
  const client = sessao.cliente
  const userId = sessao.usuario.id
  try {
    const cidade = await cidadeDaSessao(client, userId)
    if (cidade === null) return responder(request, { erro: "sem-cidade" }, 403)
    const rascunho = lerRascunhoDoImovel(corpo)
    const validacao = validatePropertyDraft(rascunho)
    if (!validacao.ok) {
      return responder(
        request,
        { erro: "dados-invalidos", campo: validacao.field, mensagem: validacao.message },
        400,
      )
    }

    // Imóvel NOVO sempre tem CEP (ADR-20261116 §1). O avô sem CEP é o que já
    // estava publicado; a primeira edição dele é que passa a exigir.
    const cep = cepDoCorpo(corpo["cep"])
    if (cep === null) {
      return responder(
        request,
        { erro: "dados-invalidos", campo: "cep", mensagem: "Informe o CEP do imóvel." },
        400,
      )
    }
    const escolha = lerEscolha(corpo["localizacaoPublica"])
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
    // Local exato é o endereço publicado: sem endereço, a escolha não se
    // sustenta na tela.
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
    if (servico === null) {
      return responder(request, { erro: "localizacao-indisponivel" }, 503)
    }
    const localizado = await localizarAnuncio({
      cliente: servico,
      pessoa: userId,
      cepBruto: cep,
      escolha,
      forcarAproximada: false,
      cidadeId: cidade.id,
    })
    if (!localizado.ok) return respostaDaLocalizacao(request, localizado)
    const localizacao = localizado.localizacao

    const criado = await client.rpc("create_property_listing", {
      p_listing: {
        ...anuncioDoRascunho(rascunho, { status: "active", localityId: cidade.id }),
        // Aproximada não publica endereço: guardá-lo seria vazar o que a pessoa
        // escolheu esconder.
        address:
          localizacao.localizacaoPublica === "exata" ? enderecoDoRascunho(rascunho.address) : null,
        neighborhood: rascunho.neighborhood.trim() || localizacao.bairroDerivado,
        cep: localizacao.cep,
        latitude: localizacao.latitude,
        longitude: localizacao.longitude,
        localizacao_publica: localizacao.localizacaoPublica,
      },
      p_details: detalhesDoRascunho(rascunho),
    })
    if (criado.error) {
      if (ehNivelDoisNecessario(criado.error)) return respostaNivelDois(request)
      const falha = interpretarErroDoBanco(criado.error.code, {
        recusado: "Sua conta não pode anunciar nesta cidade.",
        dados: "Revise os dados do anúncio.",
      })
      return responder(request, falha.corpo, falha.status)
    }
    if (typeof criado.data !== "string" || criado.data === "") {
      throw new Error("create without id")
    }
    return responder(request, { anuncio: { id: criado.data } }, 201)
  } catch {
    return responder(request, { erro: "escrita-indisponivel" }, 503)
  }
}
