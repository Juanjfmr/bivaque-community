"use client"

import { useNavigate } from "@tanstack/react-router"
import { Globe, MessagesSquare, Store, Tag } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { CabecaDePagina } from "@/components/bivaque/cabeca-de-pagina"
import { CartaoVitrineAnuncio, CartaoVitrineNegocio } from "@/components/bivaque/cartao-vitrine"
import { ChipsDeFiltro } from "@/components/bivaque/chips-de-filtro"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { EstadoDeErro } from "@/components/bivaque/estado-vazio"
import { Icone } from "@/components/bivaque/icone"
import { LinhaDeLista } from "@/components/bivaque/lista"
import { Secao } from "@/components/bivaque/secao"
import { cidadeDoConteudo } from "@/lib/casca"
import {
  buscarEncontro,
  cancelarPresenca,
  marcarPresenca,
  type Presenca,
} from "@/lib/dados/eventos"
import { type InicioDaCidade, lerInicio } from "@/lib/dados/inicio"
import { listarAnunciosSalvos, marcarSalvoAnuncio } from "@/lib/dados/mercado"
import type { NomeDeIcone } from "@/lib/icones"
import { LENTE_PADRAO, type Lente, lerLente, opcoesDeLente } from "@/lib/lentes"
import { mudancaDaLista } from "@/lib/navegacao/listas"
import {
  useCargaDaLista,
  useEntradaDaTela,
  useNavegacao,
  useRolagemEFoco,
} from "@/lib/navegacao/react"
import type { SubAbaDoMercado } from "@/lib/navegacao/rotas"
import { registrarRecente } from "@/src/busca/recentes"
import { termoAceito } from "@/src/busca/termo-url"
import { useRolagemDaRaiz } from "@/src/casca/usar-rolagem-da-raiz"
import { useCasca } from "@/src/contexto/casca"
import { capaDaCidade } from "@/src/editorial/acervo"
import { EstadoDeSessaoVencida, EstadoNegado } from "@/src/eventos/EstadosDeAcesso"
import { foiAbortada } from "@/src/eventos/formulario"
import { type TipoDeFalha, tipoDeFalha } from "@/src/eventos/tipo-de-falha"
import { CartaoDaPublicacao } from "@/src/inicio/CartaoDaPublicacao"
import { CartaoDeChegada } from "@/src/inicio/CartaoDeChegada"
import { ComeceNoBivaque } from "@/src/inicio/ComeceNoBivaque"
import { rotuloDaCategoria } from "@/src/inicio/categorias"
import { inicioVazio, vazioDoInicio } from "@/src/inicio/vazio"
import { mensagemDaFalha } from "@/src/mercado/falha"
import { Carrossel, Vazio } from "@/src/pecas/pecas"

/**
 * O Início, com o conteúdo real da cidade da sessão (LAN-F02).
 *
 * O desenho do parecer cego de 12/11: o campo "Buscar em [cidade]" é um campo
 * de verdade (o termo enviado chega a `/app/busca?q=`), o feed é uma coluna de
 * leitura — cada publicação da comunidade vira cartão — e, no computador, há
 * um trilho de contexto ao lado. Sem conteúdo, a tela mostra o que a cidade
 * ainda não tem e o caminho que resolve, nunca uma lista vazia sem saída.
 *
 * "Vou/Confirmado" do próximo encontro grava pela rota de presença do F05 e
 * mostra o que o banco devolveu. O que o banco ainda não tem — foto de anúncio
 * e de negócio, autor da pergunta, contagens de "útil" — fica de fora do
 * cartão, sem valor inventado.
 */

type Atalho = {
  readonly rota: string
  readonly aba?: SubAbaDoMercado
  readonly icone: NomeDeIcone
  readonly rotulo: string
}

const ATALHOS: readonly Atalho[] = [
  { rota: "negocios", icone: "storefront", rotulo: "Negócios" },
  { rota: "mercado", aba: "desapegos", icone: "sell", rotulo: "Desapegos" },
  { rota: "mercado", aba: "imoveis", icone: "apartment", rotulo: "Imóveis" },
  { rota: "comunidade", icone: "volunteer_activism", rotulo: "Indicações" },
]

// O vazio de verdade do Início com a pele de papel: cartão claro com hairline
// e sombra suave, nos mesmos tokens dos cartões da tela.
const PAPEL_DO_VAZIO =
  "rounded-2xl bg-(--surface-lowest) shadow-[0_6px_18px_var(--shadow-soft)] ring-1 ring-(--outline-variant)"

function resumoDoEncontro(comecaEm: string | null, local: string | null): string {
  const data = new Date(comecaEm ?? "")
  if (Number.isNaN(data.getTime())) return local ?? ""
  const dia = data.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
  const hora = data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  return local === null ? `${dia} · ${hora}` : `${dia} · ${hora} · ${local}`
}

export function Inicio() {
  const casca = useCasca()
  const navegacao = useNavegacao()
  const navegar = useNavigate()
  const [dados, setDados] = useState<InicioDaCidade | null>(null)
  const [erro, setErro] = useState<TipoDeFalha | null>(null)
  const [rodada, setRodada] = useState(0)
  // A lente mora na entrada do histórico, como a aba da Comunidade: voltar à tela
  // devolve a lente escolhida. Sem escolha, é a cidade do perfil.
  const entrada = useEntradaDaTela()
  const [lente, setLente] = useState<Lente>(
    () => lerLente(entrada.filtros["inicio-lente"]) ?? LENTE_PADRAO,
  )

  function escolherLente(id: string) {
    const nova = lerLente(id)
    if (nova === null || nova === lente) return
    setLente(nova)
    void navegacao.atualizar(mudancaDaLista("inicio-lente", nova))
  }
  const [termo, setTermo] = useState("")
  const [termoCurto, setTermoCurto] = useState(false)
  const campoDaBusca = useRef<HTMLInputElement | null>(null)
  // Negócios e perguntas do Início ainda guardam o marcador só no aparelho: eles
  // não são deste lote. O anúncio, sim: `anunciosSalvos` vem de `listing_saves`.
  const [salvos, setSalvos] = useState<ReadonlySet<string>>(() => new Set())
  const [anunciosSalvos, setAnunciosSalvos] = useState<ReadonlySet<string>>(() => new Set())
  const [avisoSalvo, setAvisoSalvo] = useState<string | null>(null)
  const [presenca, setPresenca] = useState<Presenca | null>(null)
  const [erroPresenca, setErroPresenca] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [tentativaPresenca, setTentativaPresenca] = useState(0)
  // A lista só devolve a rolagem quando o dado chegou (NAV-001).
  const carga = useCargaDaLista(dados !== null || erro !== null)
  useRolagemEFoco(carga)
  useRolagemDaRaiz("inicio", carga, "principal")

  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada e lente pedem nova leitura
  useEffect(() => {
    const controle = new AbortController()
    setDados(null)
    setErro(null)
    void lerInicio({ signal: controle.signal, lente })
      .then((valor) => {
        if (!controle.signal.aborted) setDados(valor)
      })
      .catch((falha: unknown) => {
        if (!controle.signal.aborted) setErro(tipoDeFalha(falha))
      })
    return () => controle.abort()
  }, [rodada, lente])

  const eventoId = dados?.eventos[0]?.id
  // A consulta do Início é a cidade da sessão: ela preenche a casca quando a
  // leitura do perfil não chegou (ou falhou), sem sobrescrever uma troca no chip.
  const confirmarCidadeDaSessao = casca.confirmarCidadeDaSessao
  useEffect(() => {
    if (dados !== null) confirmarCidadeDaSessao(dados.cidade)
  }, [dados, confirmarCidadeDaSessao])
  // biome-ignore lint/correctness/useExhaustiveDependencies: tentativa solicita nova leitura
  useEffect(() => {
    const controle = new AbortController()
    setPresenca(null)
    setErroPresenca(false)
    if (eventoId !== undefined) {
      void buscarEncontro(eventoId, { signal: controle.signal })
        .then((encontro) => {
          if (!controle.signal.aborted) setPresenca(encontro.presenca)
        })
        .catch(() => {
          if (!controle.signal.aborted) setErroPresenca(true)
        })
    }
    return () => controle.abort()
  }, [eventoId, tentativaPresenca])

  async function alternarPresenca(id: string) {
    if (presenca === null || gravando) return
    setGravando(true)
    setErroPresenca(false)
    try {
      setPresenca(
        presenca.minha === "going" ? await cancelarPresenca(id) : await marcarPresenca(id, "going"),
      )
    } catch {
      setErroPresenca(true)
    } finally {
      setGravando(false)
    }
  }

  const alternarSalvo = useCallback((id: string) => {
    setSalvos((atual) => {
      const proximo = new Set(atual)
      if (proximo.has(id)) proximo.delete(id)
      else proximo.add(id)
      return proximo
    })
  }, [])

  // O marcador dos anúncios é o do banco: os ids salvos das duas abas, numa
  // leitura só. Se essa leitura falhar, o cartão abre como "não salvo" — nada
  // de anúncio escondido — e o toque ainda grava (salvar duas vezes é o mesmo
  // estado).
  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada solicita nova leitura
  useEffect(() => {
    const controle = new AbortController()
    void Promise.all([
      listarAnunciosSalvos({ tipo: "item", limite: 50 }, { signal: controle.signal }),
      listarAnunciosSalvos({ tipo: "property", limite: 50 }, { signal: controle.signal }),
    ])
      .then((listas) => {
        if (controle.signal.aborted) return
        setAnunciosSalvos(new Set(listas.flatMap((lista) => lista.anuncios.map((a) => a.id))))
      })
      .catch(() => {})
    return () => controle.abort()
  }, [rodada])

  /** Salvar do Início grava de verdade: otimista, com volta atrás se recusar. */
  async function alternarSalvoDeAnuncio(id: string) {
    const alvo = !anunciosSalvos.has(id)
    const ajustar = (salvo: boolean) =>
      setAnunciosSalvos((atual) => {
        const proximo = new Set(atual)
        if (salvo) proximo.add(id)
        else proximo.delete(id)
        return proximo
      })
    setAvisoSalvo(null)
    ajustar(alvo)
    try {
      await marcarSalvoAnuncio(id, alvo)
    } catch (falha: unknown) {
      ajustar(!alvo)
      if (!foiAbortada(falha)) setAvisoSalvo(mensagemDaFalha(falha, "salvar"))
    }
  }

  /**
   * Enviar o termo abre a busca já consultando (PR #195). Vazio não navega e
   * um caractere só também não: a rota recusaria o termo, e a tela mostraria
   * erro em vez de resultado. O termo aceito entra em `?q=` e nas recentes.
   */
  async function enviarTermo(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const aceito = termoAceito(termo)
    if (aceito === null) {
      setTermoCurto(termo.trim() !== "")
      campoDaBusca.current?.focus()
      return
    }
    setTermoCurto(false)
    registrarRecente(aceito)
    casca.definirConsulta(aceito)
    await navegacao.irPara("busca")
    void navegar({
      to: "/busca",
      search: { q: aceito },
      replace: true,
      state: true,
      resetScroll: false,
    })
  }

  // O conteúdo é o da cidade da sessão, que é o que a consulta confirmou; a
  // cidade escolhida no chip fica só na faixa de visita.
  const cidade = cidadeDoConteudo(dados?.cidade ?? null, casca)
  const capa = capaDaCidade(cidade, "inicio")
  const negocios = dados?.negocios.slice(0, 4) ?? []
  const anuncios = dados?.anuncios.slice(0, 4) ?? []
  const grupos = dados?.grupos.slice(0, 2) ?? []
  const encontro = dados?.eventos[0] ?? null
  const perguntas = [...(dados?.perguntas ?? [])]
    .sort((a, b) => a.respostas - b.respostas)
    .slice(0, 4)
  const cidadeVazia = inicioVazio(dados)
  const vazio = vazioDoInicio(cidade)
  // Pedidos abertos (V1-002): perguntas da cidade sem nenhuma resposta. A lista
  // já vem sem as resolvidas; o `slice` acima põe as sem resposta primeiro.
  const pedidosAbertos = perguntas.filter((pergunta) => pergunta.respostas === 0)
  const lenteAtiva = dados?.lente ?? lente
  // Bairro só aparece como escolha quando o perfil tem bairro (sem isso, sobra só a cidade).
  const opcoesDaLente = opcoesDeLente(dados?.bairro ?? null)

  return (
    <section data-tela="inicio" className="grid gap-2">
      <ComeceNoBivaque />
      <header data-home="abertura" className="bv-home-intro">
        <div data-home="apresentacao">
          <div className="mb-4 h-32 overflow-hidden rounded-2xl ring-1 ring-(--outline-variant) sm:h-44">
            <img
              src={`${import.meta.env.BASE_URL}${capa.src.slice(1)}`}
              alt={capa.alt}
              className="size-full object-cover object-[center_58%]"
            />
          </div>
          <CabecaDePagina
            className="bv-home-heading"
            titulo={cidade === "sua cidade" ? "Sua rede na cidade" : `Sua rede em ${cidade}`}
            subtitulo="Moradia, serviços e boas indicações de famílias na sua cidade."
          />
        </div>
        <div data-home="ferramentas" className="bv-home-ferramentas">
          <search data-home="busca" className="bv-home-busca">
            <form className="bv-home-busca-form" onSubmit={enviarTermo}>
              <button
                type="submit"
                data-acao="buscar-termo"
                aria-label={`Buscar em ${cidade}`}
                className="bv-home-busca-acao min-h-11 min-w-11"
              >
                <Icone nome="search" className="size-5" />
              </button>
              <input
                ref={campoDaBusca}
                data-campo="busca-do-inicio"
                type="search"
                inputMode="search"
                enterKeyHint="search"
                value={termo}
                onChange={(evento) => {
                  setTermo(evento.target.value)
                  setTermoCurto(false)
                }}
                aria-label={`Buscar em ${cidade}`}
                aria-invalid={termoCurto ? true : undefined}
                placeholder={`Buscar em ${cidade}`}
                className="bv-home-busca-campo"
              />
              <button
                type="button"
                data-acao="busca"
                aria-label="Abrir a busca"
                onClick={() => void navegacao.irPara("busca")}
                className="bv-home-busca-acao min-h-11 min-w-11"
              >
                <Icone nome="chevron_right" className="size-5" />
              </button>
            </form>
          </search>
          {termoCurto ? (
            <p role="alert" className="text-xs text-(--destructive)">
              Escreva ao menos duas letras para buscar.
            </p>
          ) : null}
          <nav aria-label="Áreas" className="bv-home-atalhos">
            {ATALHOS.map((atalho) => (
              <button
                key={atalho.rotulo}
                type="button"
                data-acao="atalho"
                data-valor={atalho.rota}
                onClick={() =>
                  void navegacao.irPara(atalho.rota, {
                    ...(atalho.aba === undefined ? {} : { aba: atalho.aba }),
                  })
                }
                className="bv-home-atalho bv-press"
              >
                <span className="bv-home-atalho-icone">
                  <Icone nome={atalho.icone} className="size-5" />
                </span>
                <span>{atalho.rotulo}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      {erro === "sessao" ? (
        <div className="mt-4">
          <EstadoDeSessaoVencida />
        </div>
      ) : erro === "negado" ? (
        <div className="mt-4">
          <EstadoNegado texto="Sua conta não tem acesso ao início desta cidade." />
        </div>
      ) : erro === "falhou" ? (
        <div className="mt-4">
          <EstadoDeErro aoTentar={() => setRodada((valor) => valor + 1)} />
        </div>
      ) : dados === null ? (
        <div className="mt-4">
          <EsqueletoDeLista linhas={4} />
        </div>
      ) : (
        <div data-home="conteudo">
          <div data-home="leitura" className="grid min-w-0 gap-0">
            {dados.chegada === null ? null : <CartaoDeChegada cidade={cidade} />}
            {opcoesDaLente.length > 1 ? (
              <ChipsDeFiltro
                itens={opcoesDaLente}
                valor={lente}
                aoEscolher={escolherLente}
                rotulo="Lente do Início"
                className="mt-2"
              />
            ) : null}
            {lenteAtiva === "bairro" ? (
              <p className="mt-2 text-sm text-(--on-surface-variant)">
                No seu bairro, só os anúncios. Negócios, pedidos e eventos seguem da cidade inteira.
              </p>
            ) : null}
            {/* Na lente Bairro, a cidade vazia de anúncios não é "sem publicações": o vazio é do bairro. */}
            {cidadeVazia && lenteAtiva !== "bairro" ? (
              <Secao titulo={`${cidade} está começando`} className="mt-4">
                <Vazio
                  icone={Globe}
                  headingLevel="h3"
                  titulo={vazio.titulo}
                  descricao={vazio.texto}
                  className={PAPEL_DO_VAZIO}
                  acao={
                    <Botao
                      tom="tonal"
                      icone="add"
                      onClick={() => void navegacao.abrir("menu-criar")}
                    >
                      Publicar na cidade
                    </Botao>
                  }
                />
              </Secao>
            ) : (
              <>
                <Secao
                  titulo="Serviços recomendados"
                  acoes={
                    <Botao tom="texto" onClick={() => void navegacao.irPara("negocios")}>
                      Ver negócios
                    </Botao>
                  }
                >
                  <p className="text-sm text-(--on-surface-variant)">
                    Indicados pela comunidade de {cidade}
                  </p>
                  {negocios.length === 0 ? (
                    <Vazio
                      icone={Store}
                      headingLevel="h3"
                      titulo="Ainda sem negócios cadastrados"
                      descricao="As indicações da comunidade ajudarão a formar o guia de serviços."
                      className={PAPEL_DO_VAZIO}
                    />
                  ) : (
                    <Carrossel
                      rotulo="Serviços recomendados"
                      rotuloAnterior="Serviços anteriores"
                      rotuloProximo="Próximos serviços"
                    >
                      {negocios.map((negocio) => (
                        <div key={negocio.id} className="w-[min(82%,340px)] shrink-0">
                          <CartaoVitrineNegocio
                            negocio={{
                              id: negocio.id,
                              nome: negocio.nome,
                              categoria: rotuloDaCategoria(negocio.categoria),
                              cidade,
                              salvo: salvos.has(negocio.id),
                            }}
                            aoSalvar={() => alternarSalvo(negocio.id)}
                            aoAbrir={() =>
                              void navegacao.irPara("negocio", { parametros: { id: negocio.id } })
                            }
                          />
                        </div>
                      ))}
                    </Carrossel>
                  )}
                </Secao>

                <button
                  type="button"
                  data-acao="contratar"
                  onClick={() => void navegacao.irPara("pedidos")}
                  className="bv-home-contratar bv-press"
                >
                  <span className="bv-home-contratar-icone">
                    <Icone nome="build" className="size-5" />
                  </span>
                  <span className="min-w-0 grow text-left">
                    <b className="block text-sm">Precisa contratar um serviço?</b>
                    <small className="block text-xs text-(--on-surface-variant)">
                      Peça propostas à comunidade
                    </small>
                  </span>
                  <Icone nome="chevron_right" className="size-5 shrink-0 text-(--on-surface)" />
                </button>

                <Secao titulo="Oportunidades perto de você">
                  {avisoSalvo === null ? null : (
                    <p role="alert" className="text-sm text-(--destructive)">
                      {avisoSalvo}
                    </p>
                  )}
                  {anuncios.length === 0 ? (
                    <Vazio
                      icone={Tag}
                      headingLevel="h3"
                      titulo={
                        lenteAtiva === "bairro"
                          ? "Nenhum anúncio no seu bairro ainda"
                          : "As primeiras oportunidades aparecem aqui"
                      }
                      descricao={
                        lenteAtiva === "bairro"
                          ? "Os anúncios da cidade continuam na lente Cidade."
                          : "Quando alguém publicar nesta cidade, você poderá consultar e entrar em contato."
                      }
                      className={PAPEL_DO_VAZIO}
                      acao={
                        <Botao
                          tom="tonal"
                          data-acao="acao-do-vazio"
                          onClick={() =>
                            lenteAtiva === "bairro"
                              ? escolherLente("cidade")
                              : void navegacao.irPara("mercado", { aba: "desapegos" })
                          }
                        >
                          {lenteAtiva === "bairro" ? "Ver anúncios da cidade" : "Anunciar desapego"}
                        </Botao>
                      }
                    />
                  ) : (
                    <Carrossel
                      rotulo="Oportunidades perto de você"
                      rotuloAnterior="Oportunidades anteriores"
                      rotuloProximo="Próximas oportunidades"
                    >
                      {anuncios.map((anuncio) => (
                        <div key={anuncio.id} className="w-[min(82%,340px)] shrink-0">
                          <CartaoVitrineAnuncio
                            anuncio={{
                              id: anuncio.id,
                              titulo: anuncio.title,
                              preco:
                                anuncio.precoCentavos === null ? null : anuncio.precoCentavos / 100,
                              icone: anuncio.tipo === "property" ? "apartment" : "sell",
                              meta: anuncio.bairro ?? cidade,
                              salvo: anunciosSalvos.has(anuncio.id),
                            }}
                            aoSalvar={() => void alternarSalvoDeAnuncio(anuncio.id)}
                            aoAbrir={() =>
                              void navegacao.irPara("anuncio", { parametros: { id: anuncio.id } })
                            }
                          />
                        </div>
                      ))}
                    </Carrossel>
                  )}
                </Secao>

                <Secao
                  titulo="Pedidos abertos"
                  acoes={
                    <Botao tom="texto" onClick={() => void navegacao.irPara("comunidade")}>
                      Ver perguntas
                    </Botao>
                  }
                >
                  {pedidosAbertos.length === 0 ? (
                    <Vazio
                      icone={MessagesSquare}
                      headingLevel="h3"
                      titulo="Nenhum pedido esperando resposta"
                      descricao="Quando alguém pedir uma indicação, ela aparece aqui para você responder."
                      className={PAPEL_DO_VAZIO}
                      acao={
                        <Botao
                          tom="tonal"
                          data-acao="acao-do-vazio"
                          onClick={() => void navegacao.irPara("comunidade")}
                        >
                          Pedir indicação
                        </Botao>
                      }
                    />
                  ) : (
                    <div className="grid gap-2">
                      {pedidosAbertos.map((pergunta) => (
                        <CartaoDaPublicacao
                          key={pergunta.id}
                          publicacao={{
                            id: pergunta.id,
                            autor: "Alguém da cidade",
                            local: cidade,
                            quando: pergunta.grupo ?? "",
                            texto: pergunta.title,
                            respostas: pergunta.respostas,
                            resolvida: pergunta.resolvida,
                          }}
                          salva={salvos.has(pergunta.id)}
                          aoSalvar={() => alternarSalvo(pergunta.id)}
                          aoAbrir={() =>
                            void navegacao.irPara("pergunta", { parametros: { id: pergunta.id } })
                          }
                        />
                      ))}
                    </div>
                  )}
                </Secao>

                <Secao
                  titulo={cidade === "sua cidade" ? "Guia da cidade" : `Guia de ${cidade}`}
                  acoes={
                    <Botao tom="texto" onClick={() => void navegacao.irPara("guia")}>
                      Abrir guia
                    </Botao>
                  }
                >
                  <LinhaDeLista
                    icone="map"
                    titulo="Organize moradia, mudança e serviços"
                    subtitulo="Um roteiro prático para se estabelecer na cidade."
                    onClick={() => void navegacao.irPara("guia")}
                  />
                </Secao>

                <div className="mt-7 flex items-center gap-3 rounded-2xl bg-(--surface-lowest) px-4 py-3 shadow-[0_6px_18px_var(--shadow-soft)] ring-1 ring-(--outline-variant)">
                  <Icone nome="add_business" className="size-6 shrink-0 text-(--primary)" />
                  <span className="grid grow gap-0.5">
                    <b className="text-[15px]">Tem um negócio?</b>
                    <small className="text-(--on-surface-variant)">
                      Crie sua página e receba pedidos da comunidade.
                    </small>
                  </span>
                  <Botao tom="texto" onClick={() => void navegacao.irPara("negocios")}>
                    Criar página
                  </Botao>
                </div>
              </>
            )}
          </div>

          <aside data-home="contexto" aria-label="Contexto da cidade" className="min-w-0">
            {grupos.length === 0 ? null : (
              <Secao titulo="Nos seus grupos">
                <div className="grid gap-2">
                  {grupos.map((grupo) => (
                    <LinhaDeLista
                      key={grupo.id}
                      icone="group"
                      titulo={grupo.nome}
                      subtitulo={`${grupo.membros} ${grupo.membros === 1 ? "membro" : "membros"}`}
                      onClick={() =>
                        void navegacao.irPara("grupo", { parametros: { id: grupo.id } })
                      }
                    />
                  ))}
                </div>
              </Secao>
            )}

            {encontro === null ? null : (
              <Secao
                titulo="Próximo encontro"
                acoes={
                  <Botao tom="texto" onClick={() => void navegacao.irPara("agenda")}>
                    Agenda
                  </Botao>
                }
              >
                <LinhaDeLista
                  icone="event"
                  titulo={encontro.title}
                  subtitulo={resumoDoEncontro(encontro.comecaEm, encontro.local)}
                  fim={
                    <span className="text-[13px] font-medium text-(--primary)">
                      {presenca?.minha === "going" ? "Confirmado" : "Vou"}
                    </span>
                  }
                  aria-pressed={presenca?.minha === "going"}
                  disabled={presenca === null || gravando}
                  onClick={() => void alternarPresenca(encontro.id)}
                />
                {erroPresenca ? (
                  <p role="alert" className="mt-2 text-sm text-(--destructive)">
                    Não foi possível {presenca === null ? "carregar" : "gravar"} sua presença.{" "}
                    {presenca === null ? (
                      <button
                        type="button"
                        className="font-medium underline"
                        onClick={() => setTentativaPresenca((valor) => valor + 1)}
                      >
                        Tentar de novo
                      </button>
                    ) : (
                      "Tente de novo."
                    )}
                  </p>
                ) : null}
              </Secao>
            )}

            {grupos.length === 0 && encontro === null && !cidadeVazia ? (
              <Secao titulo={`Em ${cidade}`}>
                <div className="grid gap-2">
                  <LinhaDeLista
                    icone="group"
                    titulo="Grupos da cidade"
                    subtitulo="Converse com quem tem a mesma rotina."
                    onClick={() => void navegacao.irPara("comunidade")}
                  />
                  <LinhaDeLista
                    icone="event"
                    titulo="Encontros"
                    subtitulo="Veja a agenda da cidade."
                    onClick={() => void navegacao.irPara("agenda")}
                  />
                </div>
              </Secao>
            ) : null}
          </aside>
        </div>
      )}
    </section>
  )
}
