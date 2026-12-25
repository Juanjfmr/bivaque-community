import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import type { InicioDaCidade } from "@/lib/dados/inicio"
import { type Lente, opcoesDeLente } from "@/lib/lentes"
import { rotuloDoPreco } from "@/src/desapegos/anuncio"
import {
  AtalhoObjeto,
  Botao,
  BotaoIcone,
  BotaoPerfil,
  CampoBuscaBotao,
  CartaoDesapego,
  CartaoDestaque,
  CartaoNegocio,
  CartaoPergunta,
  CenaRua,
  contar,
  Esqueleto,
  Icon,
  LinhaAjuste,
  Lista,
  type LuzRua,
  luzDaHora,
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
  negocioDoInicio,
  podeVoltarParaCidade,
  rotuloDoEvento,
  separarPerguntas,
  tituloDosDesapegos,
  vazioDosDesapegos,
} from "@/src/inicio/apresentacao"
import { ATALHOS, type Atalho } from "@/src/inicio/atalhos"
import { bairroConfirmado, erroDoInicio, juntarInicio, useInicio } from "@/src/inicio/consulta"
import { inicioVazio } from "@/src/inicio/vazio"
import { destinoDaSugestao } from "@/src/negocios/navegacao"
import { irParaPerguntar } from "@/src/perguntas/navegacao"
import { guardarRascunhoPerguntar, lerRascunhoPerguntar } from "@/src/perguntas/rascunho"
import { escopoDaConta } from "@/src/sessao/cache"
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

function Perguntas({ dados, ir }: { dados: InicioDaCidade; ir: ReturnType<typeof useIrPara> }) {
  const { destaque, esperando, respondidas } = separarPerguntas(dados.perguntas)
  if (destaque === null) return null
  return (
    <section aria-label="Perguntas" className="min-w-0">
      <TituloSecao titulo="Perguntas" />
      <div className="mx-4">
        <CartaoPergunta
          titulo={destaque.title}
          respostas={destaque.respostas}
          {...(destaque.grupo !== null ? { tag: destaque.grupo } : {})}
          onClick={() => ir("pergunta", { id: destaque.id })}
        />
      </div>
      {esperando.length > 0 && (
        <>
          <h3 className="disp px-4 pt-4 text-titulo-3">Esperando resposta</h3>
          <Lista variante="linhas">
            {esperando.map((pergunta) => (
              <LinhaAjuste
                key={pergunta.id}
                icone="forum"
                titulo={pergunta.title}
                onClick={() => ir("pergunta", { id: pergunta.id })}
              />
            ))}
          </Lista>
        </>
      )}
      {respondidas.length > 0 && (
        <>
          <h3 className="disp px-4 pt-4 text-titulo-3">Já têm resposta</h3>
          <Lista variante="linhas">
            {respondidas.map((pergunta) => (
              <LinhaAjuste
                key={pergunta.id}
                icone="forum"
                titulo={pergunta.title}
                desc={contar(pergunta.respostas, "resposta", "respostas")}
                onClick={() => ir("pergunta", { id: pergunta.id })}
              />
            ))}
          </Lista>
        </>
      )}
      <div className="flex justify-end px-4 pt-2">
        <Botao variante="texto" tamanho="p" onClick={() => ir("comunidade")}>
          {TEXTOS.acoes.verTodas}
        </Botao>
      </div>
    </section>
  )
}

function saudacaoDaHora(hora = new Date().getHours()): string {
  return hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite"
}

export function Explorar() {
  const [lente, setLente] = useState<Lente>("cidade")
  const [compacto, setCompacto] = useState(false)
  const [luz, setLuz] = useState<LuzRua>(() => luzDaHora())
  const raiz = useRef<HTMLDivElement>(null)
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
  const nome = usePerfilDaConta().data?.perfil.nome?.trim() ?? ""

  useEffect(() => {
    const relogio = window.setInterval(() => setLuz(luzDaHora()), 60_000)
    return () => window.clearInterval(relogio)
  }, [])

  useEffect(() => {
    const caixa = raiz.current?.closest("main")
    if (caixa === null || caixa === undefined) return
    const aoRolar = () => setCompacto(caixa.scrollTop > 24)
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
    if (destino !== null) void navegar({ to: destino })
  }
  const tocarAtalho = (atalho: Atalho) => {
    if (vazio) perguntar(atalho.pergunta)
    else void navegar({ href: atalho.destino })
  }

  const blocoPerguntas = dados !== null && !vazio ? <Perguntas dados={dados} ir={ir} /> : null
  const blocoNegocios =
    dados !== null && !vazio && dados.negocios.length > 0 ? (
      <section aria-label="Negócios" className="min-w-0">
        <TituloSecao titulo="Negócios" />
        <Trilho rotulo="Negócios">
          {dados.negocios.map((negocio) => (
            <CartaoNegocio
              key={negocio.id}
              negocio={negocioDoInicio(negocio)}
              aoAbrir={() => ir("negocio", { id: negocio.id })}
            />
          ))}
        </Trilho>
      </section>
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
        <TituloSecao titulo={tituloDosDesapegos(lente, bairro)} />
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
    <div ref={raiz} className={cn("-mx-4 min-w-0", umaColuna && "-mt-6")}>
      <header className="sticky top-0 z-30 h-0">
        {compacto && (
          <div className="vidro flex min-h-16 items-center gap-1 pr-1 pl-4 shadow-[0_1px_0_var(--bv-linha)]">
            <span className="flex min-w-0 flex-1 items-center gap-1 text-corpo font-semibold">
              <Icon name="location_on" className="text-titulo-3 text-primary" />
              <span className="min-w-0 wrap-break-word">{cidade || "Explorar"}</span>
            </span>
            <BotaoIcone icone="search" rotulo="Buscar" onClick={abrirBuscaDaCidade} />
            <BotaoIcone icone="notifications" rotulo="Avisos" onClick={() => ir("avisos")} />
          </div>
        )}
      </header>

      <div className="relative overflow-hidden">
        <CenaRua luz={luz} viva={!compacto} className="absolute inset-0 size-full" />
        {vazio && luz === "dia" && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-64 bg-linear-to-b from-ceu via-ceu/80 to-transparent"
          />
        )}
        <div
          className={cn(
            "relative flex flex-col",
            umaColuna ? "px-4 pt-4 pb-12" : "px-6 pt-4 pb-10",
            vazio ? "min-h-[300px]" : umaColuna ? "min-h-[180px]" : "min-h-[160px]",
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            {/* no computador a marca já está no menu lateral; na coluna estreita ela quebraria o nome */}
            {umaColuna && disposicao.marcaNoTopo && (
              <Suspense
                fallback={
                  <span
                    className={cn("size-12 flex-none", compacto && "invisible")}
                    aria-hidden="true"
                  />
                }
              >
                <Marca
                  className={cn(
                    "size-12 flex-none rounded-full ring-2 ring-ceu",
                    compacto && "invisible",
                  )}
                />
              </Suspense>
            )}
            <h1 className="flex min-h-12 min-w-0 items-center gap-2 rounded-pilula bg-background px-4 text-corpo font-semibold text-foreground">
              <Icon name="location_on" className="text-titulo-3 text-primary" />
              <span className="min-w-0 wrap-break-word">{cidade || "Explorar"}</span>
            </h1>
            <span className="flex-1" />
            <BotaoIcone
              variante="vidro"
              icone="notifications"
              rotulo="Avisos"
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
                "min-w-0 pt-6",
                luz === "dia" ? "text-ceu-foreground" : "text-noite-foreground",
              )}
            >
              <p className="text-corpo font-semibold">{saudacao}</p>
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
                "m-0 grid min-w-0 grid-cols-2 gap-3 border-0 p-0 @min-[14rem]:grid-cols-4",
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

      <div className={cn("grid min-w-0 gap-8 pt-6", !umaColuna && "gap-6 px-6")}>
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

        {dados !== null && vazio && (
          <div className={cn("min-w-0", !umaColuna && "col-span-2")}>
            <ComecoDaCidade cidade={dados.cidade} perguntar={() => perguntar()} indicar={indicar} />
          </div>
        )}

        {dados !== null && !vazio ? (
          umaColuna ? (
            <>
              {blocoPerguntas}
              {blocoNegocios}
              {blocoGuia}
              {blocoDesapegos}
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
    </div>
  )
}
