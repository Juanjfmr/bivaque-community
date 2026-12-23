import { useLocation, useNavigate } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { useBusca } from "@/src/busca/consulta"
import {
  criarFluxoDaBusca,
  type FluxoDaBusca,
  focoAposApagar,
  termoEmTela,
} from "@/src/busca/fluxo"
import { termoAceito, termoDaUrl } from "@/src/busca/termo-url"
import {
  Botao,
  BotaoIcone,
  CampoBusca,
  Chip,
  contar,
  Esqueleto,
  Estado,
  LinhaAjuste,
  Lista,
  TEXTOS,
  TituloSecao,
} from "@/src/ds"
import { descricaoDoAnuncio } from "@/src/inicio/apresentacao"
import { iconeDaCategoria, rotuloDaCategoria } from "@/src/inicio/categorias"
import { destinoDeVoltaDaBusca } from "@/src/navegacao/voltar"
import { escopoDaConta } from "@/src/sessao/cache"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { BLOCOS_COM_TELA } from "./blocos-sem-tela"
import { useIrPara } from "./navegacao"

const ID_DO_CAMPO = "busca-campo"
const idDoApagar = (indice: number) => `busca-apagar-${indice}`

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo}>
      <TituloSecao titulo={titulo} />
      {children}
    </section>
  )
}

export function Busca() {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const ir = useIrPara()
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
  const [focoPendente, setFocoPendente] = useState<string | null>(null)

  useEffect(() => () => fluxo.destruir(), [fluxo])

  useEffect(() => {
    fluxo.sincronizarUrl(termoDaUrl(localizacao.searchStr))
  }, [fluxo, localizacao.searchStr])

  // biome-ignore lint/correctness/useExhaustiveDependencies: refoca depois que a lista de recentes muda no DOM
  useEffect(() => {
    if (focoPendente === null) return
    setFocoPendente(null)
    if (typeof document !== "undefined") document.getElementById(focoPendente)?.focus()
  }, [focoPendente, estado.recentes])

  const consulta = useBusca(estado.termo)
  const termoVisivel = termoEmTela(estado.texto, estado.termo)
  const aceito = termoAceito(estado.texto) ?? ""
  const dados = consulta.data
  const vazioNaBusca =
    dados !== undefined &&
    dados.negocios.length === 0 &&
    dados.perguntas.length === 0 &&
    dados.anuncios.length === 0 &&
    !(BLOCOS_COM_TELA.grupo && dados.grupos.length > 0) &&
    !(BLOCOS_COM_TELA.guia && dados.guia.length > 0)
  const fraseDaBusca = BLOCOS_COM_TELA.guia
    ? BLOCOS_COM_TELA.grupo
      ? "Busque negócios, perguntas, desapegos, grupos e o guia da cidade."
      : "Busque negócios, perguntas, desapegos e o guia da cidade."
    : BLOCOS_COM_TELA.grupo
      ? "Busque negócios, perguntas, desapegos e grupos."
      : "Busque negócios, perguntas e desapegos."

  const voltar = () => {
    const origem = (localizacao.state as { origem?: unknown }).origem
    void navegar({ href: destinoDeVoltaDaBusca(origem) })
  }

  const apagar = (recente: string) => {
    const indice = estado.recentes.indexOf(recente)
    setFocoPendente(
      focoAposApagar(indice, estado.recentes.length) === "proximo"
        ? idDoApagar(indice)
        : ID_DO_CAMPO,
    )
    fluxo.apagarRecente(recente)
  }

  return (
    <div className="-mx-4 min-w-0">
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="sr-only">Busca</h1>
        <header className="vidro sticky top-0 z-20 flex items-center gap-2 px-2 py-2">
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
            {estado.recentes.length > 0 ? (
              <section aria-label="Buscas recentes">
                <div className="flex items-center justify-between pb-2">
                  <h2 className="text-corpo-p font-semibold text-muted-foreground">Recentes</h2>
                  <Botao
                    variante="texto"
                    tamanho="p"
                    onClick={() => {
                      setFocoPendente(ID_DO_CAMPO)
                      fluxo.limparRecentes()
                    }}
                  >
                    Limpar
                  </Botao>
                </div>
                <ul className="flex flex-wrap gap-2">
                  {estado.recentes.map((recente, indice) => (
                    <li key={recente} className="flex items-center gap-1">
                      <Chip icone="history" onClick={() => fluxo.abrirRecente(recente)}>
                        {recente}
                      </Chip>
                      <BotaoIcone
                        id={idDoApagar(indice)}
                        icone="close"
                        rotulo={`Apagar busca ${recente}`}
                        className="text-muted-foreground"
                        onClick={() => apagar(recente)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <p className="text-corpo-p text-muted-foreground">{fraseDaBusca}</p>
            )}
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

        {termoVisivel !== "" && consulta.isSuccess && vazioNaBusca && (
          <Estado
            tipo="vazio"
            ilustracao="busca"
            titulo={TEXTOS.estados.semResultadoBusca(termoVisivel)}
            descricao="Tente outra palavra ou veja os negócios da cidade."
            acao="Ver negócios"
            onAcao={() => ir("negocios")}
            className="mx-auto max-w-2xl"
          />
        )}

        {dados !== undefined && termoVisivel !== "" && !vazioNaBusca && (
          <>
            {dados.negocios.length > 0 && (
              <Bloco titulo="Negócios">
                <Lista variante="linhas">
                  {dados.negocios.map((negocio) => (
                    <LinhaAjuste
                      key={negocio.id}
                      icone={iconeDaCategoria(negocio.categoria)}
                      titulo={negocio.nome}
                      desc={rotuloDaCategoria(negocio.categoria)}
                      onClick={() => fluxo.abrirResultado(() => ir("negocio", { id: negocio.id }))}
                    />
                  ))}
                </Lista>
              </Bloco>
            )}

            {dados.perguntas.length > 0 && (
              <Bloco titulo="Perguntas">
                <Lista variante="linhas">
                  {dados.perguntas.map((pergunta) => (
                    <LinhaAjuste
                      key={pergunta.id}
                      icone="forum"
                      titulo={pergunta.title}
                      desc={
                        pergunta.respostas > 0
                          ? contar(pergunta.respostas, "resposta", "respostas")
                          : "Sem resposta ainda"
                      }
                      onClick={() =>
                        fluxo.abrirResultado(() => ir("pergunta", { id: pergunta.id }))
                      }
                    />
                  ))}
                </Lista>
              </Bloco>
            )}

            {dados.anuncios.length > 0 && (
              <Bloco titulo="Desapegos">
                <Lista variante="linhas">
                  {dados.anuncios.map((anuncio) => (
                    <LinhaAjuste
                      key={anuncio.id}
                      icone="sell"
                      titulo={anuncio.title}
                      desc={descricaoDoAnuncio(anuncio)}
                      onClick={() => fluxo.abrirResultado(() => ir("anuncio", { id: anuncio.id }))}
                    />
                  ))}
                </Lista>
              </Bloco>
            )}

            {BLOCOS_COM_TELA.grupo && dados.grupos.length > 0 && (
              <Bloco titulo="Grupos">
                <Lista variante="linhas">
                  {dados.grupos.map((grupo) => (
                    <LinhaAjuste
                      key={grupo.id}
                      icone="group"
                      titulo={grupo.nome}
                      desc={contar(grupo.membros, "membro", "membros")}
                      onClick={() => fluxo.abrirResultado(() => ir("grupo", { id: grupo.id }))}
                    />
                  ))}
                </Lista>
              </Bloco>
            )}

            {BLOCOS_COM_TELA.guia && dados.guia.length > 0 && (
              <Bloco titulo="Guia">
                <Lista variante="linhas">
                  {dados.guia.map((item) => (
                    <LinhaAjuste
                      key={item.id}
                      icone="menu_book"
                      titulo={item.title}
                      {...(item.detalhe !== null ? { desc: item.detalhe } : {})}
                      onClick={() => fluxo.abrirResultado(() => ir("verbete", { id: item.id }))}
                    />
                  ))}
                </Lista>
              </Bloco>
            )}
          </>
        )}
      </div>
    </div>
  )
}
