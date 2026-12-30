import { useLocation, useNavigate } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import { useBusca } from "@/src/busca/consulta"
import { criarFluxoDaBusca, type FluxoDaBusca, termoEmTela } from "@/src/busca/fluxo"
import {
  contagemDoBloco,
  LIMITE_POR_BLOCO,
  lugaresAntesDosNegocios,
  termosDaBusca,
} from "@/src/busca/locais"
import { termoAceito, termoDaUrl } from "@/src/busca/termo-url"
import {
  AreaToque,
  ArteNome,
  Botao,
  BotaoIcone,
  CampoBusca,
  contar,
  Esqueleto,
  Estado,
  Etiqueta,
  FotoDesapego,
  Icon,
  LinhaNegocio,
  LinhaTarefa,
  Lista,
  marcar,
  type NomeIcone,
  Pilulas,
  TEXTOS,
} from "@/src/ds"
import { descricaoDoAnuncio } from "@/src/inicio/apresentacao"
import { formaDaCategoria, iconeDaCategoria, rotuloDaCategoria } from "@/src/inicio/categorias"
import { useAbrirLugares } from "@/src/lugares/navegacao"
import { destinoDeVoltaDaBusca } from "@/src/navegacao/voltar"
import { buscaDoRoteador, FILTROS_DE_NEGOCIOS_VAZIOS } from "@/src/negocios/filtros"
import { destinoDaSugestao, estadoComOrigemDaSugestao } from "@/src/negocios/navegacao"
import { irParaPerguntar } from "@/src/perguntas/navegacao"
import { sugerirTituloDaPergunta } from "@/src/perguntas/rascunho"
import { escopoDaConta } from "@/src/sessao/cache"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { BLOCOS_COM_TELA } from "./blocos-sem-tela"
import { LugaresDaBusca } from "./LugaresDaBusca"
import { useIrPara } from "./navegacao"

const ID_DO_CAMPO = "busca-campo"
const NEGOCIOS_NA_ENTRADA = 6
const LUGARES_NA_ENTRADA = 3
const LUGARES_NO_FILTRO = 8

const TIPOS = ["negocios", "lugares", "perguntas", "desapegos", "grupos", "guia"] as const
type TipoDeResultado = (typeof TIPOS)[number]
const NOMES: Readonly<Record<TipoDeResultado, string>> = {
  negocios: "Negócios",
  lugares: "Saúde e escolas",
  perguntas: "Perguntas",
  desapegos: "Desapegos",
  grupos: "Grupos",
  guia: "Guia",
}

const SUGESTOES: readonly (readonly [NomeIcone, string, string])[] = [
  ["electrical_services", "Eletricista", "Tomada, chuveiro, disjuntor"],
  ["local_shipping", "Frete", "Levar móveis e mudança"],
  ["stethoscope", "Pediatra", "Médicos, hospitais e postos"],
  ["school", "Creche", "Escolas públicas e particulares"],
  ["bakery_dining", "Bolo", "Aniversário e encomendas"],
  ["checkroom", "Costura", "Barra, ajuste e conserto"],
  ["directions_bus", "Condução escolar", "Levar e buscar na escola"],
  ["chair", "Sofá", "Entre os desapegos da cidade"],
]

function Bloco({ titulo, n, children }: { titulo: string; n: number; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="pt-4">
      <div className="flex items-center gap-2 px-4 pb-1">
        <h2 className="text-rotulo tracking-wide text-muted-foreground uppercase">{titulo}</h2>
        <Etiqueta>{contagemDoBloco(n)}</Etiqueta>
      </div>
      {children}
    </section>
  )
}

/** Uma linha de resultado: ícone ou foto, o título com o termo marcado e o detalhe. */
function Resultado({
  inicio,
  titulo,
  detalhe,
  onClick,
}: {
  inicio: ReactNode
  titulo: ReactNode
  detalhe: string | null
  onClick: () => void
}) {
  return (
    <AreaToque onClick={onClick} className="flex items-start gap-3 px-4 py-3">
      {inicio}
      <span className="min-w-0 flex-1 wrap-break-word">
        <b className="block text-corpo leading-5 font-semibold">{titulo}</b>
        {detalhe !== null && (
          <span className="num mt-1 block text-rotulo text-muted-foreground">{detalhe}</span>
        )}
      </span>
    </AreaToque>
  )
}

export function Busca() {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const ir = useIrPara()
  const abrirLugares = useAbrirLugares()
  const navegarRef = useRef(navegar)
  navegarRef.current = navegar

  const fluxoRef = useRef<FluxoDaBusca | null>(null)
  if (fluxoRef.current === null) {
    fluxoRef.current = criarFluxoDaBusca({
      termoInicial: termoDaUrl(localizacao.searchStr),
      escopo: escopoDaConta,
      navegar: (destino) => {
        void navegarRef.current({ href: destino, replace: true, state: true })
      },
    })
  }
  const fluxo = fluxoRef.current
  const estado = useSyncExternalStore(fluxo.inscrever, fluxo.obterEstado, fluxo.obterEstado)
  /* o filtro vale só para o termo em que foi tocado: termo novo volta para Tudo */
  const [filtro, setFiltro] = useState<{ termo: string; tipo: TipoDeResultado } | null>(null)

  useEffect(() => () => fluxo.destruir(), [fluxo])

  useEffect(() => {
    fluxo.sincronizarUrl(termoDaUrl(localizacao.searchStr))
  }, [fluxo, localizacao.searchStr])

  const consulta = useBusca(estado.termo)
  const termoVisivel = termoEmTela(estado.texto, estado.termo)
  const aceito = termoAceito(estado.texto) ?? ""
  const dados = consulta.data
  const contagem: Readonly<Record<TipoDeResultado, number>> = {
    negocios: dados?.negocios.length ?? 0,
    lugares: dados?.totalDeLocais ?? 0,
    perguntas: dados?.perguntas.length ?? 0,
    desapegos: dados?.anuncios.length ?? 0,
    grupos: BLOCOS_COM_TELA.grupo ? (dados?.grupos.length ?? 0) : 0,
    guia: BLOCOS_COM_TELA.guia ? (dados?.guia.length ?? 0) : 0,
  }
  const comItens = TIPOS.filter((tipo) => contagem[tipo] > 0)
  const ativo =
    filtro !== null && filtro.termo === termoVisivel && contagem[filtro.tipo] > 0
      ? filtro.tipo
      : null
  const mostra = (tipo: TipoDeResultado) => contagem[tipo] > 0 && (ativo === null || ativo === tipo)
  const visiveis = comItens.filter(mostra)
  const total = visiveis.reduce((soma, tipo) => soma + contagem[tipo], 0)
  const cortada = visiveis.some((tipo) => tipo !== "lugares" && contagem[tipo] >= LIMITE_POR_BLOCO)
  const destaque = termosDaBusca(termoVisivel)

  const voltar = () => {
    const origem = (localizacao.state as { origem?: unknown }).origem
    void navegar({ href: destinoDeVoltaDaBusca(origem) })
  }
  /* a busca vira o título da pergunta; quem já tem rascunho continua de onde parou */
  const perguntar = (titulo: string) => {
    sugerirTituloDaPergunta(escopoDaConta(), titulo)
    fluxo.abrirResultado(() => void irParaPerguntar({ navegar, origem: "/busca" }))
  }
  const sugerir = () => {
    const destino = destinoDaSugestao()
    if (destino !== null) void navegar({ to: destino, state: estadoComOrigemDaSugestao })
  }
  const verNegocios = () => {
    const destino = rotaPorNome("negocios")?.caminho
    if (destino === undefined) return
    fluxo.abrirResultado(
      () =>
        void navegar({
          to: destino,
          search: buscaDoRoteador({ ...FILTROS_DE_NEGOCIOS_VAZIOS, q: termoVisivel }),
        }),
    )
  }

  const lugares =
    dados !== undefined && mostra("lugares") ? (
      <LugaresDaBusca
        lugares={dados.locais}
        total={dados.totalDeLocais}
        termo={termoVisivel}
        max={ativo === "lugares" ? LUGARES_NO_FILTRO : LUGARES_NA_ENTRADA}
        aoVerTodos={() => fluxo.abrirResultado(() => abrirLugares({ q: termoVisivel }))}
        aoAbrir={(id) => fluxo.abrirResultado(() => ir("lugar", { id }))}
      />
    ) : null
  const lugaresAntes =
    dados !== undefined &&
    lugaresAntesDosNegocios(
      termoVisivel,
      { quantos: dados.totalDeLocais, porTipo: dados.locaisPorTipo },
      contagem.negocios,
    )

  return (
    <div className="-mx-4 -mt-6 min-w-0">
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="sr-only">Busca</h1>
        <header className="sticky top-0 z-20 flex min-h-16 items-center gap-1 bg-background px-2 py-2 shadow-[0_1px_0_var(--bv-linha)]">
          <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={voltar} />
          <CampoBusca
            id={ID_DO_CAMPO}
            autoFocus
            valor={estado.texto}
            onChange={(valor) => fluxo.digitar(valor)}
            onKeyDown={(evento) => {
              if (evento.key === "Enter" && !evento.nativeEvent.isComposing) fluxo.enter()
            }}
            rotulo="Buscar em tudo"
            placeholder="Buscar em tudo"
            className="min-w-0 flex-1"
          />
        </header>

        {estado.texto.trim() === "" && (
          <div className="px-4 pt-4">
            {estado.recentes.length > 0 && (
              <section aria-label="Buscas recentes" className="pb-4">
                <div className="flex items-center justify-between pb-2">
                  <h2 className="text-corpo-p font-semibold text-muted-foreground">Recentes</h2>
                  <Botao
                    variante="texto"
                    className="px-3"
                    onClick={() => {
                      fluxo.limparRecentes()
                      document.getElementById(ID_DO_CAMPO)?.focus()
                    }}
                  >
                    {TEXTOS.acoes.limpar}
                  </Botao>
                </div>
                <ul className="flex flex-wrap gap-2">
                  {estado.recentes.map((recente) => (
                    <li key={recente} className="max-w-full">
                      <AreaToque
                        onClick={() => fluxo.abrirRecente(recente)}
                        className="inline-flex w-auto max-w-full items-center gap-1 rounded-pilula bg-card px-4 text-corpo-p shadow-[inset_0_0_0_1px_var(--bv-linha)]"
                      >
                        <Icon
                          name="history"
                          className="flex-none text-subtitulo text-muted-foreground"
                        />
                        <span className="truncate">{recente}</span>
                      </AreaToque>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section aria-label="Comece por aqui">
              <h2 className="pb-1 text-corpo-p font-semibold text-muted-foreground">
                Comece por aqui
              </h2>
              <Lista variante="soltas" className="mx-0">
                {SUGESTOES.map(([icone, titulo, texto]) => (
                  <div key={titulo}>
                    <LinhaTarefa
                      compacta
                      icone={icone}
                      titulo={titulo}
                      texto={texto}
                      onClick={() => fluxo.abrirRecente(titulo)}
                    />
                  </div>
                ))}
              </Lista>
            </section>
          </div>
        )}

        {estado.texto.trim() !== "" && aceito === "" && (
          <p className="px-4 pt-4 text-corpo-p text-muted-foreground">
            Digite ao menos duas letras para buscar.
          </p>
        )}

        {termoVisivel !== "" && consulta.isPending && (
          <div className="grid gap-4 px-4 pt-4">
            <Esqueleto variante="linha" />
            <Esqueleto variante="linha" />
          </div>
        )}

        {termoVisivel !== "" && consulta.isError && (
          <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
        )}

        {termoVisivel !== "" && consulta.isSuccess && comItens.length === 0 && (
          <Estado
            tipo="vazio"
            ilustracao="busca"
            titulo={TEXTOS.estados.semResultadoBusca(termoVisivel)}
            descricao={TEXTOS.estados.semResultadoDetalhe}
            acao="Perguntar à cidade"
            onAcao={() => perguntar(termoVisivel)}
            acaoSecundaria={
              <Botao variante="texto" onClick={sugerir}>
                Sugerir um negócio novo
              </Botao>
            }
            className="mx-auto max-w-2xl pt-12"
          />
        )}

        {dados !== undefined && termoVisivel !== "" && comItens.length > 0 && (
          <div className="pb-6">
            <p role="status" className="num px-4 pt-3 pb-1 text-corpo-p text-muted-foreground">
              {cortada ? `Mostrando ${total} resultados` : contar(total, "resultado", "resultados")}
            </p>
            {comItens.length > 1 && (
              <Pilulas
                rotulo="Tipo de resultado"
                ops={[
                  ["tudo", "Tudo"],
                  ...comItens.map((tipo): [string, string] => [
                    tipo,
                    `${NOMES[tipo]} ${
                      tipo === "lugares" ? contagem.lugares : contagemDoBloco(contagem[tipo])
                    }`,
                  ]),
                ]}
                valor={ativo ?? "tudo"}
                onChange={(valor) => {
                  const tipo = TIPOS.find((item) => item === valor)
                  setFiltro(tipo === undefined ? null : { termo: termoVisivel, tipo })
                }}
              />
            )}

            {lugaresAntes && lugares}

            {mostra("negocios") && (
              <Bloco titulo="Negócios" n={contagem.negocios}>
                <Lista variante="soltas">
                  {dados.negocios.slice(0, NEGOCIOS_NA_ENTRADA).map((negocio) => (
                    <div key={negocio.id}>
                      <LinhaNegocio
                        negocio={{
                          nome: negocio.nome,
                          tipo: rotuloDaCategoria(negocio.categoria),
                          bairro: negocio.bairro ?? dados.cidade,
                        }}
                        {...(negocio.indicacoes > 0
                          ? {
                              indicacoes: {
                                rotulo: contar(
                                  negocio.indicacoes,
                                  "família indica",
                                  "famílias indicam",
                                ),
                              },
                            }
                          : {})}
                        semFoto={
                          <ArteNome
                            id={negocio.id}
                            nome={negocio.nome}
                            forma={formaDaCategoria(negocio.categoria)}
                            icone={iconeDaCategoria(negocio.categoria)}
                          />
                        }
                        destaque={destaque}
                        aoAbrir={() =>
                          fluxo.abrirResultado(() => ir("negocio", { id: negocio.id }))
                        }
                      />
                    </div>
                  ))}
                </Lista>
                {contagem.negocios > NEGOCIOS_NA_ENTRADA && (
                  <Botao variante="texto" className="mx-4 mt-1 px-2" onClick={verNegocios}>
                    {contagem.negocios >= LIMITE_POR_BLOCO
                      ? "Ver mais negócios"
                      : `Ver os ${contagem.negocios} negócios`}
                  </Botao>
                )}
              </Bloco>
            )}

            {!lugaresAntes && lugares}

            {mostra("perguntas") && (
              <Bloco titulo="Perguntas" n={contagem.perguntas}>
                {dados.perguntas.map((pergunta) => (
                  <Resultado
                    key={pergunta.id}
                    inicio={<Icon name="forum" className="mt-0.5 text-titulo-2 text-primary" />}
                    titulo={marcar(pergunta.title, destaque)}
                    detalhe={
                      pergunta.respostas > 0
                        ? contar(pergunta.respostas, "resposta", "respostas")
                        : TEXTOS.estados.semResposta
                    }
                    onClick={() => fluxo.abrirResultado(() => ir("pergunta", { id: pergunta.id }))}
                  />
                ))}
              </Bloco>
            )}

            {mostra("desapegos") && (
              <Bloco titulo="Desapegos" n={contagem.desapegos}>
                {dados.anuncios.map((anuncio) => (
                  <Resultado
                    key={anuncio.id}
                    inicio={
                      <span className="size-14 flex-none overflow-hidden rounded-medio bg-muted">
                        <FotoDesapego fotos={anuncio.foto === null ? [] : [anuncio.foto]} />
                      </span>
                    }
                    titulo={marcar(anuncio.title, destaque)}
                    detalhe={descricaoDoAnuncio(anuncio)}
                    onClick={() => fluxo.abrirResultado(() => ir("anuncio", { id: anuncio.id }))}
                  />
                ))}
              </Bloco>
            )}

            {mostra("grupos") && (
              <Bloco titulo="Grupos" n={contagem.grupos}>
                {dados.grupos.map((grupo) => (
                  <Resultado
                    key={grupo.id}
                    inicio={<Icon name="group" className="mt-0.5 text-titulo-2 text-primary" />}
                    titulo={marcar(grupo.nome, destaque)}
                    detalhe={contar(grupo.membros, "membro", "membros")}
                    onClick={() => fluxo.abrirResultado(() => ir("grupo", { id: grupo.id }))}
                  />
                ))}
              </Bloco>
            )}

            {mostra("guia") && (
              <Bloco titulo="Guia" n={contagem.guia}>
                {dados.guia.map((item) => (
                  <Resultado
                    key={item.id}
                    inicio={<Icon name="menu_book" className="mt-0.5 text-titulo-2 text-primary" />}
                    titulo={marcar(item.title, destaque)}
                    detalhe={item.detalhe}
                    onClick={() => fluxo.abrirResultado(() => ir("verbete", { id: item.id }))}
                  />
                ))}
              </Bloco>
            )}

            <section
              aria-label="Não era isso?"
              className="mx-4 mt-8 rounded-folha bg-secondary p-4 text-secondary-foreground"
            >
              <h2 className="disp text-titulo-3">Não era isso?</h2>
              <p className="mt-0.5 text-corpo-p">
                Pergunte às famílias. Sua busca já vira a pergunta.
              </p>
              <Botao icone="forum" className="mt-3" onClick={() => perguntar(termoVisivel)}>
                Perguntar
              </Botao>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
