import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import type { InicioDaCidade } from "@/lib/dados/inicio"
import { type Lente, opcoesDeLente } from "@/lib/lentes"
import { useNaoLidasDoSino } from "@/src/avisos/sino"
import { rotuloDoPreco } from "@/src/desapegos/anuncio"
import {
  AreaToque,
  ArteNome,
  AtalhoObjeto,
  Botao,
  BotaoIcone,
  BotaoPerfil,
  CampoBuscaBotao,
  CartaoDesapego,
  CartaoDestaque,
  CartaoVitrine,
  CenaRua,
  contar,
  Esqueleto,
  Icon,
  LinhaAjuste,
  Lista,
  type LuzRua,
  luzDaHora,
  MuralPergunta,
  Pilulas,
  TEXTOS,
  TituloSecao,
  Trilho,
  useDisposicao,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import {
  mostrarDesapegos,
  mostrarSeletorDeLente,
  mostrarVazioGeral,
  podeVoltarParaCidade,
  rotuloDoEvento,
  separarPerguntas,
  tituloDosDesapegos,
  vazioDosDesapegos,
} from "@/src/inicio/apresentacao"
import { ATALHOS, type Atalho } from "@/src/inicio/atalhos"
import { formaDaCategoria, iconeDaCategoria, rotuloDaCategoria } from "@/src/inicio/categorias"
import { bairroConfirmado, erroDoInicio, juntarInicio, useInicio } from "@/src/inicio/consulta"
import { inicioVazio } from "@/src/inicio/vazio"
import { destinoDaSugestao, estadoComOrigemDaSugestao } from "@/src/negocios/navegacao"
import { notaDaVila } from "@/src/negocios/vila"
import { abrirJaIndicando, irParaPerguntar } from "@/src/perguntas/navegacao"
import { guardarRascunhoPerguntar, lerRascunhoPerguntar } from "@/src/perguntas/rascunho"
import { escopoDaConta } from "@/src/sessao/cache"
import { CriarFlutuante } from "@/src/telas/CriarFlutuante"
import { haQuanto } from "@/src/telas/comum"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { usePerfilDaConta } from "@/src/voce/consulta"
import { iniciaisDoNome } from "@/src/voce/formato"
import { BLOCOS_COM_TELA } from "./blocos-sem-tela"
import { ComecoDaCidade } from "./ComecoDaCidade"
import { useAbrirBusca, useIrPara } from "./navegacao"

/* a marca carrega em separado: não pesa na abertura do app */
const Marca = lazy(() =>
  import("@/src/ds/componentes/Selo").then((modulo) => ({ default: modulo.SeloB })),
)

/* a folha só carrega quando a pessoa toca na cidade */
const FolhaDaCidade = lazy(() =>
  import("@/src/telas/cidade/FolhaDaCidade").then((modulo) => ({ default: modulo.FolhaDaCidade })),
)

/* sem rede, a seção só não aparece */
const DesdeAUltimaVisita = lazy(() =>
  import("./DesdeAUltimaVisita").catch(() => ({ default: () => null })),
)

const OQueTemHoje = lazy(() => import("./OQueTemHoje").catch(() => ({ default: () => null })))

const AtendemAgora = lazy(() => import("./AtendemAgora").catch(() => ({ default: () => null })))

const FaixaDaEpoca = lazy(() => import("./FaixaDaEpoca").catch(() => ({ default: () => null })))

function Perguntas({
  dados,
  ir,
  perguntar,
}: {
  dados: InicioDaCidade
  ir: ReturnType<typeof useIrPara>
  perguntar: () => void
}) {
  const [vez, setVez] = useState(0)
  const { destaque, esperando, respondidas } = separarPerguntas(dados.perguntas, vez)
  if (destaque === null) return null
  const abrir = () => ir("pergunta", { id: destaque.id })
  const atual = esperando.length === 0 ? 0 : vez % esperando.length
  return (
    <section aria-label="Perguntas" className="min-w-0">
      <MuralPergunta
        titulo={destaque.title}
        rotulo={esperando.length > 0 ? "Ninguém respondeu ainda" : "Uma família perguntou"}
        respostas={destaque.respostas}
        detalhe={
          [haQuanto(destaque.criadaEm), destaque.grupo === null ? "" : `no grupo ${destaque.grupo}`]
            .filter((parte) => parte !== "")
            .join(", ") || undefined
        }
        posicao={esperando.length > 1 ? { atual: atual + 1, total: esperando.length } : undefined}
        onOutra={() => setVez(atual + 1)}
        onConheco={() => {
          abrirJaIndicando(destaque.id)
          abrir()
        }}
        onVer={abrir}
      />
      <div className="px-4 pt-6">
        {respondidas.length > 0 && <h2 className="disp text-titulo-3">Já têm resposta</h2>}
        <Lista variante="soltas" className="mx-0">
          {respondidas.map((pergunta) => (
            <LinhaAjuste
              key={pergunta.id}
              titulo={pergunta.title}
              desc={[
                contar(pergunta.respostas, "resposta", "respostas"),
                haQuanto(pergunta.criadaEm),
              ]
                .filter((parte) => parte !== "")
                .join(", ")}
              onClick={() => ir("pergunta", { id: pergunta.id })}
              className="px-0 py-4"
            />
          ))}
        </Lista>
        <div className="flex flex-wrap gap-2 pt-1">
          <Botao variante="tonal" icone="forum" onClick={perguntar}>
            {TEXTOS.acoes.fazerUmaPergunta}
          </Botao>
          <Botao variante="texto" onClick={() => ir("comunidade")}>
            {TEXTOS.acoes.verTodas}
          </Botao>
        </div>
      </div>
    </section>
  )
}

function NegociosDaCidade({
  dados,
  abrir,
  verTodos,
}: {
  dados: InicioDaCidade
  abrir: (id: string) => void
  verTodos: (href: string) => void
}) {
  const [recorte, setRecorte] = useState("cidade")
  const { bairro, negociosDoBairro } = dados
  const doBairro = bairro !== null && recorte === "bairro" ? negociosDoBairro : null
  const negocios = doBairro === null ? dados.negocios : doBairro.itens
  const total = doBairro === null ? dados.totalDeNegocios : doBairro.total
  /* a contagem de moradores só vem para quem mora na vila */
  const moradores = doBairro?.moradores
  const titulo =
    doBairro === null
      ? "Negócios da cidade"
      : moradores === undefined
        ? `Negócios no bairro ${bairro}`
        : "Negócios da vila"
  const sub = [
    ...(total === null ? [] : [contar(total, "negócio", "negócios")]),
    ...(moradores === undefined ? [] : [`${moradores} de moradores`]),
  ].join(", ")
  return (
    <section aria-label="Negócios" className="min-w-0">
      <TituloSecao
        titulo={titulo}
        {...(sub === "" ? {} : { sub })}
        acao={TEXTOS.acoes.verTodos}
        onAcao={() =>
          verTodos(
            doBairro === null
              ? "/negocios"
              : `/negocios?${new URLSearchParams(
                  moradores === undefined ? { bairro: bairro ?? "" } : { vila: "1" },
                )}`,
          )
        }
      />
      {bairro !== null && negociosDoBairro !== null && (
        <Pilulas
          ops={[
            ["cidade", `Toda ${dados.cidade}`],
            ["bairro", bairro],
          ]}
          valor={recorte}
          icones={{
            cidade: "location_city",
            ...(negociosDoBairro.moradores === undefined ? {} : { bairro: "holiday_village" }),
          }}
          onChange={setRecorte}
          rotulo="Onde procurar os negócios"
          className="pb-2"
        />
      )}
      {negocios.length === 0 ? (
        <p className="px-4 text-corpo-p text-muted-foreground">
          Nenhum negócio disse que atende o bairro {bairro}.
        </p>
      ) : (
        <Trilho key={recorte} rotulo="Negócios">
          {negocios.map((negocio) => (
            <CartaoVitrine
              key={negocio.id}
              nome={negocio.nome}
              detalhe={rotuloDaCategoria(negocio.categoria)}
              nota={notaDaVila(negocio.vila)}
              semFoto={
                <ArteNome
                  id={negocio.id}
                  nome={negocio.nome}
                  forma={formaDaCategoria(negocio.categoria)}
                  icone={iconeDaCategoria(negocio.categoria)}
                  className="absolute inset-0"
                />
              }
              onAbrir={() => abrir(negocio.id)}
            />
          ))}
        </Trilho>
      )}
    </section>
  )
}

function saudacaoDaHora(hora = new Date().getHours()): string {
  if (hora >= 5 && hora < 12) return "Bom dia"
  return hora >= 12 && hora < 18 ? "Boa tarde" : "Boa noite"
}

export function Explorar() {
  const [lente, setLente] = useState<Lente>("cidade")
  const [compacto, setCompacto] = useState(false)
  const [folhaDaCidade, setFolhaDaCidade] = useState<"nunca" | "aberta" | "fechada">("nunca")
  const [luz, setLuz] = useState<LuzRua>(() => luzDaHora())
  const raiz = useRef<HTMLDivElement>(null)
  const vazioRef = useRef(false)
  const disposicao = useDisposicao()
  const umaColuna = disposicao.umaColuna
  const cliente = useQueryClient()
  const escopo = escopoDaConta()
  const consulta = useInicio(lente)
  const dados = consulta.data === undefined ? null : juntarInicio(consulta.data.pages)
  const bairro = dados !== null ? dados.bairro : bairroConfirmado(cliente, escopo)
  const abrirBusca = useAbrirBusca()
  const ir = useIrPara()
  const navegar = useNavigate()
  const naoLidas = useNaoLidasDoSino()
  const nome = usePerfilDaConta().data?.perfil.nome?.trim() ?? ""

  useEffect(() => {
    const relogio = window.setInterval(() => setLuz(luzDaHora()), 60_000)
    return () => window.clearInterval(relogio)
  }, [])

  useEffect(() => {
    const caixa = raiz.current?.closest("main")
    if (caixa === null || caixa === undefined) return
    const aoRolar = () => setCompacto(caixa.scrollTop > (vazioRef.current ? 250 : 118))
    aoRolar()
    caixa.addEventListener("scroll", aoRolar, { passive: true })
    return () => caixa.removeEventListener("scroll", aoRolar)
  }, [])

  const cidade = dados?.cidade ?? ""
  const opcoes = opcoesDeLente(bairro)
  const semConteudoVisivel =
    dados !== null &&
    dados.perguntas.length === 0 &&
    dados.negocios.length === 0 &&
    dados.anuncios.length === 0 &&
    (!BLOCOS_COM_TELA.grupo || dados.grupos.length === 0) &&
    (!BLOCOS_COM_TELA.evento || dados.eventos.length === 0)
  const vazio =
    dados !== null &&
    lente === "cidade" &&
    dados.lente === "cidade" &&
    mostrarVazioGeral(lente, inicioVazio(dados) || semConteudoVisivel)
  vazioRef.current = vazio
  const temDesapegos = dados !== null && mostrarDesapegos(bairro, dados.anuncios.length > 0)
  const carregando = consulta.isPending && dados === null
  const erro = erroDoInicio(dados !== null, consulta)
  const erroGeral = erro === "geral"
  const erroDePagina = erro === "pagina"
  const pilulasSoltas = mostrarSeletorDeLente(opcoes.length > 1, vazio, dados !== null, erroGeral)

  const abrirBuscaDaCidade = () => abrirBusca("")
  const saudacao = nome === "" ? saudacaoDaHora() : `${saudacaoDaHora()}, ${nome.split(/\s+/)[0]}`
  /* sem o rascunho de outra pergunta por cima: quem já escreveu continua de onde parou */
  const perguntar = (titulo = "") => {
    const rascunho = lerRascunhoPerguntar(escopo)
    if (titulo !== "" && rascunho.titulo === "" && rascunho.texto === "") {
      guardarRascunhoPerguntar(escopo, { ...rascunho, titulo })
    }
    void irParaPerguntar({ navegar, origem: "/" })
  }
  const indicar = () => {
    const destino = destinoDaSugestao()
    if (destino !== null) void navegar({ to: destino, state: estadoComOrigemDaSugestao })
  }
  const tocarAtalho = (atalho: Atalho) => {
    if (vazio) perguntar(atalho.pergunta)
    else void navegar({ href: atalho.destino })
  }

  const blocoPerguntas =
    dados !== null && !vazio ? (
      <Perguntas dados={dados} ir={ir} perguntar={() => perguntar()} />
    ) : null
  const blocoNegocios =
    dados !== null && !vazio && dados.negocios.length > 0 ? (
      <NegociosDaCidade
        dados={dados}
        abrir={(id) => ir("negocio", { id })}
        verTodos={(href) => void navegar({ href })}
      />
    ) : null
  const abertos = dados?.abertos ?? []
  const blocoAbertos =
    !vazio && abertos.length > 0 ? (
      <Suspense>
        <AtendemAgora negocios={abertos} abrir={(id) => ir("negocio", { id })} />
      </Suspense>
    ) : null
  const blocoGuia =
    dados !== null && !vazio ? (
      <section aria-label="Guia da cidade" className="min-w-0">
        <Lista variante="linhas" className="mt-2">
          <LinhaAjuste
            icone="menu_book"
            titulo="Guia da cidade"
            desc="Colégios, hospitais, transportadoras e despachantes"
            onClick={() => ir("guia")}
          />
        </Lista>
      </section>
    ) : null
  const blocoDesapegos =
    dados !== null && !vazio && temDesapegos ? (
      <section aria-label="Desapegos" className="min-w-0">
        <TituloSecao
          titulo={tituloDosDesapegos(lente, bairro)}
          acao={TEXTOS.acoes.verTodos}
          onAcao={() => void navegar({ href: "/comunidade?aba=desapegos" })}
        />
        {opcoes.length > 1 && (
          <Pilulas
            ops={opcoes.map((opcao) => [opcao.id, opcao.rotulo] as [string, string])}
            valor={lente}
            onChange={(valor) => setLente(valor as Lente)}
            rotulo="Onde procurar os desapegos"
          />
        )}
        {dados.anuncios.length > 0 ? (
          <Trilho rotulo="Desapegos" className="pt-2">
            {dados.anuncios.map((anuncio) => (
              <CartaoDesapego
                key={anuncio.id}
                titulo={anuncio.title}
                preco={anuncio.precoCentavos === null ? 0 : anuncio.precoCentavos / 100}
                precoTexto={rotuloDoPreco(anuncio.precoCentavos)}
                {...(anuncio.bairro !== null ? { bairro: anuncio.bairro } : {})}
                fotos={anuncio.foto === null ? [] : [anuncio.foto]}
                onAbrir={() => ir("anuncio", { id: anuncio.id })}
              />
            ))}
          </Trilho>
        ) : (
          <div className="flex flex-col items-start gap-2 px-4 pt-2">
            <p className="text-corpo-p text-muted-foreground">
              {vazioDosDesapegos(lente, dados.bairro)}
            </p>
            {podeVoltarParaCidade(lente, dados.bairro) && (
              <Botao variante="tonal" onClick={() => setLente("cidade")}>
                Ver na cidade
              </Botao>
            )}
          </div>
        )}
      </section>
    ) : null
  const blocoEventos =
    dados !== null && !vazio && BLOCOS_COM_TELA.evento && dados.eventos.length > 0 ? (
      <section aria-label="Eventos" className="min-w-0">
        <TituloSecao titulo="Eventos" />
        <Lista variante="linhas">
          {dados.eventos.map((evento) => {
            const descricao = rotuloDoEvento(evento.comecaEm, evento.local)
            return (
              <LinhaAjuste
                key={evento.id}
                icone="event"
                titulo={evento.title}
                {...(descricao !== "" ? { desc: descricao } : {})}
                onClick={() => ir("evento", { id: evento.id })}
              />
            )
          })}
        </Lista>
      </section>
    ) : null
  const blocoGrupos =
    dados !== null && !vazio && BLOCOS_COM_TELA.grupo && dados.grupos.length > 0 ? (
      <section aria-label="Seus grupos" className="min-w-0">
        <TituloSecao titulo="Seus grupos" />
        <Lista variante="linhas">
          {dados.grupos.map((grupo) => (
            <LinhaAjuste
              key={grupo.id}
              icone="group"
              titulo={grupo.nome}
              desc={contar(grupo.membros, "membro", "membros")}
              onClick={() => ir("grupo", { id: grupo.id })}
            />
          ))}
        </Lista>
      </section>
    ) : null
  const blocoVerMais =
    dados !== null && !vazio && (consulta.hasNextPage || erroDePagina) ? (
      <div className={cn("min-w-0", umaColuna && "px-4")}>
        {erroDePagina && (
          <p role="alert" className="pb-2 text-center text-corpo-p text-fechado">
            Não foi possível carregar mais.
          </p>
        )}
        {consulta.hasNextPage ? (
          <Botao
            variante="texto"
            cheio
            carregando={consulta.isFetchingNextPage}
            textoCarregando="Carregando"
            onClick={() => void consulta.fetchNextPage()}
          >
            Ver mais
          </Botao>
        ) : (
          erroDePagina && (
            <Botao variante="texto" cheio onClick={() => void consulta.fetchNextPage()}>
              {TEXTOS.acoes.tentarDeNovo}
            </Botao>
          )
        )}
      </div>
    ) : null

  return (
    <div ref={raiz} className={"-mx-4 -mt-6 min-w-0"}>
      <header className="sticky top-0 z-30 h-0">
        {compacto && (
          <div className="flex min-h-16 items-center gap-1 bg-background py-2 pr-2 pl-4 shadow-[0_1px_0_var(--bv-linha)]">
            <CampoBuscaBotao
              texto={vazio ? "Escreva sua pergunta" : cidade ? `Buscar em ${cidade}` : "Buscar"}
              rotulo={vazio ? "Escrever uma pergunta" : "Buscar na cidade"}
              onClick={vazio ? () => perguntar() : abrirBuscaDaCidade}
              className="min-h-12 text-corpo-p"
            />
            <BotaoIcone
              icone="notifications"
              ponto={naoLidas > 0}
              rotulo={TEXTOS.rotulos.notificacoes(naoLidas)}
              onClick={() => ir("avisos")}
            />
            <BotaoPerfil
              {...(nome === "" ? {} : { iniciais: iniciaisDoNome(nome) })}
              onClick={() => ir("voce")}
            />
          </div>
        )}
      </header>

      <div className="relative overflow-hidden bg-cena">
        {/* na coluna única a cena tem altura própria: vazia mostra o céu, cheia mostra as casas */}
        <CenaRua
          luz={luz}
          viva={!compacto}
          className={cn(
            "absolute inset-x-0",
            umaColuna ? cn("h-95", vazio ? "top-0" : "-top-33") : "inset-y-0",
          )}
        />
        <div
          className={cn(
            "relative flex flex-col px-4 pt-2",
            umaColuna ? "pb-12" : "px-6 pt-4 pb-10",
            vazio
              ? "min-h-78 [@media(max-height:760px)]:min-h-59"
              : umaColuna
                ? "min-h-43"
                : "min-h-40",
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            {/* no computador a marca já está no menu lateral; na coluna estreita ela quebraria o nome */}
            {umaColuna && disposicao.marcaNoTopo && (
              <Suspense
                fallback={
                  <span
                    className={cn("size-11 flex-none", compacto && "invisible")}
                    aria-hidden="true"
                  />
                }
              >
                <Marca
                  className={cn(
                    "size-11 flex-none rounded-full ring-2 ring-ceu",
                    compacto && "invisible",
                  )}
                />
              </Suspense>
            )}
            <h1 className="min-w-0 text-corpo-p font-semibold text-foreground">
              {cidade === "" ? (
                <span className="flex min-h-12 items-center rounded-pilula bg-background px-4">
                  Explorar
                </span>
              ) : (
                <AreaToque
                  aria-haspopup="dialog"
                  onClick={() => setFolhaDaCidade("aberta")}
                  className="flex min-w-0 items-center gap-1 rounded-pilula bg-background pr-2 pl-4"
                >
                  <Icon name="location_on" className="text-titulo-3 text-primary" />
                  <span className="min-w-0 wrap-break-word">{cidade}</span>
                  <span className="sr-only">. Trocar</span>
                  <Icon name="arrow_drop_down" className="text-titulo-3" />
                </AreaToque>
              )}
            </h1>
            <span className="flex-1" />
            <BotaoIcone
              variante="vidro"
              icone="notifications"
              ponto={naoLidas > 0}
              rotulo={TEXTOS.rotulos.notificacoes(naoLidas)}
              onClick={() => ir("avisos")}
            />
            <BotaoPerfil
              {...(nome === "" ? {} : { iniciais: iniciaisDoNome(nome) })}
              onClick={() => ir("voce")}
            />
          </div>
          {vazio && (
            <div
              className={cn(
                "min-w-0 pt-4",
                luz === "dia" ? "text-ceu-foreground" : "text-noite-foreground",
              )}
            >
              <p className="text-corpo font-medium">{saudacao}</p>
              <p className="disp text-display leading-10 font-extrabold wrap-break-word">
                {cidade}
              </p>
            </div>
          )}
        </div>
      </div>

      <div
        className={cn(
          "relative -mt-6 rounded-t-folha bg-background px-4 pt-6",
          !umaColuna && "px-6",
        )}
      >
        <section aria-labelledby="titulo-preciso" className="min-w-0">
          {dados !== null && !vazio && (
            <p className="flex flex-wrap justify-between gap-x-3 text-corpo-p text-muted-foreground">
              <span>{saudacao}</span>
              {bairro !== null && <span className="font-semibold text-foreground">{bairro}</span>}
            </p>
          )}
          <h2 id="titulo-preciso" className="disp text-titulo-2">
            Do que você precisa hoje?
          </h2>
          <CampoBuscaBotao
            texto={vazio ? "Escreva sua pergunta" : "Escreva, como “chaveiro”"}
            rotulo={
              vazio ? "Escrever uma pergunta" : cidade ? `Buscar em ${cidade}` : "Buscar na cidade"
            }
            onClick={vazio ? () => perguntar() : abrirBuscaDaCidade}
            className="mt-3"
          />
          <div className="@container pt-4">
            <fieldset
              aria-label="Do que você precisa hoje?"
              className={cn(
                "m-0 grid min-w-0 grid-cols-2 gap-x-2 gap-y-3 border-0 p-0 @min-[14rem]:grid-cols-4",
                !umaColuna && "@min-[40rem]:grid-cols-8",
              )}
            >
              {ATALHOS.map((atalho) => (
                <AtalhoObjeto
                  key={atalho.id}
                  imagem={atalho.imagem}
                  titulo={atalho.rotulo}
                  onClick={() => tocarAtalho(atalho)}
                />
              ))}
            </fieldset>
          </div>
        </section>
      </div>

      <div className={cn("grid min-w-0 gap-3 pt-6", !umaColuna && "gap-6 px-6")}>
        {carregando && (
          <div className={cn("grid min-w-0 gap-4 px-4", !umaColuna && "col-span-2")}>
            <Esqueleto variante="titulo" />
            <Esqueleto variante="cartao" />
            <Esqueleto variante="cartao" />
          </div>
        )}

        {pilulasSoltas && (
          <div
            className={cn("flex min-w-0 flex-col items-start gap-2", !umaColuna && "col-span-2")}
          >
            <Pilulas
              ops={opcoes.map((opcao) => [opcao.id, opcao.rotulo] as [string, string])}
              valor={lente}
              onChange={(valor) => setLente(valor as Lente)}
              rotulo="Onde procurar os desapegos"
            />
            {podeVoltarParaCidade(lente, bairro) && (
              <Botao variante="tonal" className="mx-4" onClick={() => setLente("cidade")}>
                Ver na cidade
              </Botao>
            )}
          </div>
        )}

        {erroGeral && (
          <div className={cn("min-w-0 px-4", !umaColuna && "col-span-2")}>
            <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
          </div>
        )}

        {dados !== null && dados.chegada !== null && (
          <CartaoDestaque
            variante="mudanca"
            className={cn("min-w-0 px-4 pt-4", !umaColuna && "col-span-2")}
            sobretitulo="Minha Mudança"
            icone="local_shipping"
            titulo="Veja a sua lista"
            descricao="O que fazer antes e depois de chegar."
            onClick={() => ir("mudanca")}
          />
        )}

        {dados !== null && !vazio && (
          <Suspense>
            <div className={cn("min-w-0 empty:hidden", !umaColuna && "col-span-2")}>
              <DesdeAUltimaVisita />
            </div>
          </Suspense>
        )}

        {dados !== null && !vazio && (
          <Suspense>
            <div className={cn("min-w-0 empty:hidden", !umaColuna && "col-span-2")}>
              <OQueTemHoje />
            </div>
          </Suspense>
        )}

        {dados !== null && !vazio && (
          <Suspense>
            <div className={cn("min-w-0 empty:hidden", !umaColuna && "col-span-2")}>
              <FaixaDaEpoca chegando={dados.chegada !== null} perguntar={perguntar} />
            </div>
          </Suspense>
        )}

        {dados !== null && vazio && (
          <div className={cn("min-w-0", !umaColuna && "col-span-2")}>
            <ComecoDaCidade cidade={dados.cidade} perguntar={() => perguntar()} indicar={indicar} />
          </div>
        )}

        {dados !== null && !vazio ? (
          umaColuna ? (
            <>
              {blocoPerguntas}
              {blocoAbertos}
              {blocoNegocios}
              {blocoDesapegos}
              {blocoGuia}
              {blocoEventos}
              {blocoGrupos}
              {blocoVerMais}
            </>
          ) : (
            <>
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-start gap-6">
                <div className="grid min-w-0 content-start gap-6">
                  {blocoPerguntas}
                  {blocoEventos}
                  {blocoGrupos}
                </div>
                <div className="grid min-w-0 content-start gap-6">
                  {blocoAbertos}
                  {blocoNegocios}
                  {blocoGuia}
                  {blocoDesapegos}
                </div>
              </div>
              {blocoVerMais}
            </>
          )
        ) : null}
      </div>
      {dados !== null && !vazio && <CriarFlutuante discreto />}
      {folhaDaCidade !== "nunca" && (
        <Suspense>
          <FolhaDaCidade
            aberta={folhaDaCidade === "aberta"}
            onFechar={() => setFolhaDaCidade("fechada")}
          />
        </Suspense>
      )}
    </div>
  )
}
