import { HeartPulse, PartyPopper } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { CabecaDePagina } from "@/components/bivaque/cabeca-de-pagina"
import { CartaoDeNegocio } from "@/components/bivaque/cartao-de-anuncio"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { EstadoVazio } from "@/components/bivaque/estado-vazio"
import { Grade } from "@/components/bivaque/grade"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { type ListaDeNegocios, lerNegocios } from "@/lib/dados/negocios"
import {
  useCargaDaLista,
  useEntradaDaTela,
  useNavegacao,
  useRolagemEFoco,
} from "@/lib/navegacao/react"
import { tituloDaRota } from "@/lib/navegacao/rotas"
import { type ItemDeSegmento, Segmentos } from "@/src/pecas/segmentos"
import { capaDoNegocio } from "@/src/editorial/acervo"
import { FalhaDaLeitura } from "./FalhaDaLeitura"
import "./filtros.css"

function rotuloDaCategoria(id: string, nome: string) {
  if (id === "casa_e_reformas") return "Casa e reformas"
  if (id === "assistencia_tecnica") return "Assistência técnica"
  return nome
}

function IconeDaCategoria({ id, className = "" }: { id: string; className?: string }) {
  const IconeCategoria =
    id === "saude_e_bem_estar" ? HeartPulse : id === "eventos_e_festas" ? PartyPopper : null

  return IconeCategoria === null ? null : (
    <IconeCategoria
      aria-hidden="true"
      className={`size-4 shrink-0 ${className}`}
      strokeWidth={1.75}
    />
  )
}

/**
 * A lista de negócios da cidade (F07), com as três seções do Mercado no topo.
 *
 * A página tem nome próprio ("Mercado da cidade") — antes ela e a aba se
 * chamavam "Negócios" — e as seções são segmentos que navegam de verdade. A
 * contagem de cada segmento é a que a lista daquela seção já entrega, com o `+`
 * quando há mais páginas; falha de leitura deixa a seção sem número, nunca com
 * zero inventado.
 */

export function anexarPagina(atual: ListaDeNegocios, nova: ListaDeNegocios): ListaDeNegocios {
  return { ...nova, negocios: [...atual.negocios, ...nova.negocios] }
}

export function Negocios() {
  const navegacao = useNavegacao()
  const entrada = useEntradaDaTela()
  const categoria = entrada.filtros["categoria-negocio"] ?? ""
  const [dados, setDados] = useState<ListaDeNegocios | null>(null)
  const [categorias, setCategorias] = useState<ListaDeNegocios["categorias"]>([])
  const [categoriaCarregada, setCategoriaCarregada] = useState<string | null>(null)
  const [erro, setErro] = useState<unknown>(null)
  const [categoriaDoErro, setCategoriaDoErro] = useState<string | null>(null)
  const [rodada, setRodada] = useState(0)
  const [mais, setMais] = useState(false)
  const [erroMais, setErroMais] = useState(false)
  const [salvos, setSalvos] = useState<ReadonlySet<string>>(() => new Set())
  const controle = useRef<AbortController | null>(null)

  // A lista só devolve a rolagem quando o dado chegou (NAV-001): voltar de um
  // negócio não restaura a posição sobre uma lista ainda vazia.
  const dadosVisiveis = categoriaCarregada === categoria ? dados : null
  const erroVisivel = categoriaDoErro === categoria ? erro : null
  const carga = useCargaDaLista(dadosVisiveis !== null || erroVisivel !== null)
  useRolagemEFoco(carga)
  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada repete a leitura por pedido da pessoa
  useEffect(() => {
    const leitura = new AbortController()
    controle.current = leitura
    setDados(null)
    setErro(null)
    setMais(false)
    setErroMais(false)
    void lerNegocios({ categoria, signal: leitura.signal })
      .then((lidos) => {
        if (!leitura.signal.aborted) {
          setCategorias(lidos.categorias)
          setCategoriaCarregada(categoria)
          setDados(lidos)
        }
      })
      .catch((falha: unknown) => {
        if (!leitura.signal.aborted) {
          setCategoriaDoErro(categoria)
          setErro(falha)
        }
      })
    return () => leitura.abort()
  }, [categoria, rodada])

  async function carregarMais() {
    const leitura = controle.current
    if (dados === null || dados.proximo === null || mais || leitura === null) return
    setMais(true)
    setErroMais(false)
    try {
      const lidos = await lerNegocios({ categoria, depois: dados.proximo, signal: leitura.signal })
      if (!leitura.signal.aborted)
        setDados((atual) => (atual === null ? lidos : anexarPagina(atual, lidos)))
    } catch {
      if (!leitura.signal.aborted) setErroMais(true)
    } finally {
      if (!leitura.signal.aborted) setMais(false)
    }
  }

  // O caminho real de cadastro é o Meu negócio: a ficha é criada na tela que
  // gerencia a página, e o botão leva direto para lá (F07, RUN-177).
  const anunciar = () => void navegacao.irPara("meu-negocio")

  const segmentos: readonly ItemDeSegmento[] = [
    {
      id: "desapegos",
      rotulo: "Desapegos",
      contagem: null,
    },
    {
      id: "imoveis",
      rotulo: "Imóveis",
      contagem: null,
    },
    {
      id: "negocios",
      rotulo: "Negócios",
      contagem: null,
    },
  ]

  return (
    <section data-tela="negocios" className="grid min-w-0 gap-3">
      <CabecaDePagina
        className="rounded-2xl bg-(--surface-low) px-4"
        titulo={tituloDaRota("negocios")}
        subtitulo={
          dadosVisiveis === null
            ? "Serviços da sua cidade."
            : `O que a comunidade de ${dadosVisiveis.cidade} está anunciando.`
        }
        acao={
          <Botao tom="texto" onClick={() => void navegacao.irPara("pedidos")}>
            Meus pedidos
          </Botao>
        }
      />
      <Segmentos
        itens={segmentos}
        valor="negocios"
        rotulo="Seções do Mercado"
        grupo="mercado"
        aoEscolher={(secao) => void navegacao.irPara(secao, { replace: true })}
        acao={
          <Botao tom="preenchido" icone="add" data-acao="anunciar-negocio" onClick={anunciar}>
            Divulgar meu negócio
          </Botao>
        }
      />
      {categorias.length === 0 ? null : (
        <>
          <div
            data-segmento="sim"
            className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-2xl bg-(--surface-low) p-1"
          >
            <fieldset className="m-0 min-w-0 max-w-full border-0 p-0">
              <legend className="sr-only">Categorias de negócios</legend>
              <ToggleGroup
                type="single"
                value={categoria || "todas"}
                onValueChange={(novo) => {
                  if (novo !== "") {
                    void navegacao.atualizar({
                      filtros: { "categoria-negocio": novo === "todas" ? "" : novo },
                    })
                  }
                }}
                variant="outline"
                spacing={2}
                aria-label="Categorias de negócios"
                className="w-max min-w-full flex-nowrap pr-2"
              >
                {[{ id: "todas", nome: "Todas" }, ...categorias].map((item) => {
                  const ativo = (categoria || "todas") === item.id
                  return (
                    <ToggleGroupItem
                      key={item.id}
                      value={item.id}
                      data-chip={item.id}
                      data-estado={ativo ? "on" : "off"}
                      aria-label={`Filtrar por ${rotuloDaCategoria(item.id, item.nome)}`}
                      className={`bv-filtro-categoria inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl whitespace-nowrap px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ring) ${
                        ativo
                          ? "bg-(--primary) text-(--primary-foreground) data-[state=on]:bg-(--primary) data-[state=on]:text-(--primary-foreground)"
                          : "bg-(--surface-lowest) text-(--foreground) ring-1 ring-(--outline-variant)"
                      }`}
                    >
                      <IconeDaCategoria id={item.id} className={ativo ? "" : "text-(--primary)"} />
                      {rotuloDaCategoria(item.id, item.nome)}
                    </ToggleGroupItem>
                  )
                })}
              </ToggleGroup>
            </fieldset>
          </div>
        </>
      )}
      {erroVisivel !== null ? (
        <FalhaDaLeitura falha={erroVisivel} aoTentar={() => setRodada((atual) => atual + 1)} />
      ) : dadosVisiveis === null ? (
        <EsqueletoDeLista linhas={4} />
      ) : (
        <>
          {dadosVisiveis.negocios.length === 0 ? (
            <EstadoVazio
              titulo="Ainda sem negócios cadastrados"
              texto="Quando um negócio desta categoria estiver disponível na sua cidade, ele aparece aqui."
              icone="storefront"
              acao={{ rotulo: "Divulgar meu negócio", aoAcionar: anunciar }}
            />
          ) : (
            <>
              <p className="text-sm text-(--on-surface-variant)">
                {dadosVisiveis.negocios.length}{" "}
                {dadosVisiveis.negocios.length === 1 ? "negócio" : "negócios"} em{" "}
                {dadosVisiveis.cidade}
              </p>
              <Grade formato="cartoes">
                {dadosVisiveis.negocios.map((negocio) => {
                  const temIcone = ["saude_e_bem_estar", "eventos_e_festas"].includes(
                    negocio.categoria,
                  )
                  return (
                    <div key={negocio.id} className="relative">
                      <CartaoDeNegocio
                        negocio={{
                          id: negocio.id,
                          nome: negocio.nome,
                          categoria: rotuloDaCategoria(negocio.categoria, negocio.categoriaNome),
                          fonte: capaDoNegocio(negocio.categoria).src,
                          cidade: dadosVisiveis.cidade,
                          salvo: salvos.has(negocio.id),
                        }}
                        aoAbrir={() =>
                          void navegacao.irPara("negocio", { parametros: { id: negocio.id } })
                        }
                        aoSalvar={() =>
                          setSalvos((atual) => {
                            const proximos = new Set(atual)
                            if (proximos.has(negocio.id)) proximos.delete(negocio.id)
                            else proximos.add(negocio.id)
                            return proximos
                          })
                        }
                      />
                      {temIcone ? (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 left-0 z-10 grid aspect-video w-full place-items-center"
                        >
                          <span className="grid size-11 place-items-center rounded-xl bg-(--surface-lowest) text-(--primary) ring-1 ring-(--outline-variant)">
                            <IconeDaCategoria id={negocio.categoria} className="size-5" />
                          </span>
                        </span>
                      ) : null}
                    </div>
                  )
                })}
              </Grade>
            </>
          )}
          {erroMais ? (
            <p role="alert" className="text-sm text-(--destructive)">
              Não foi possível carregar mais negócios. Os anteriores continuam aqui.
            </p>
          ) : null}
          {dadosVisiveis.proximo === null ? null : (
            <Botao tom="contornado" disabled={mais} onClick={() => void carregarMais()}>
              {mais ? "Carregando…" : erroMais ? "Tentar de novo" : "Ver mais negócios"}
            </Botao>
          )}
        </>
      )}
    </section>
  )
}
