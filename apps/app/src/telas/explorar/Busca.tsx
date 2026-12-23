import { useLocation, useNavigate } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { ESPERA_DA_BUSCA_MS, useBusca } from "@/src/busca/consulta"
import { apagarRecente, lerRecentes, limparRecentes, registrarRecente } from "@/src/busca/recentes"
import { caminhoDaBusca, termoAceito, termoDaUrl } from "@/src/busca/termo-url"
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
import { escopoDaConta } from "@/src/sessao/cache"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { useIrPara } from "./navegacao"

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
  const escopo = escopoDaConta()
  const termoNaUrl = termoDaUrl(localizacao.search as Readonly<Record<string, unknown>>)
  const [texto, setTexto] = useState(termoNaUrl)
  const [termo, setTermo] = useState(termoNaUrl)
  const [recentes, setRecentes] = useState<string[]>(() => lerRecentes(undefined, escopo))
  const ultimoEnviado = useRef<string | null>(null)
  const pularEspera = useRef(false)
  const consulta = useBusca(termo)

  useEffect(() => {
    const daUrl = termoDaUrl(localizacao.search as Readonly<Record<string, unknown>>)
    if (ultimoEnviado.current !== null && ultimoEnviado.current === caminhoDaBusca(daUrl)) {
      ultimoEnviado.current = null
      setTermo(daUrl)
      return
    }
    setTexto(daUrl)
    setTermo(daUrl)
  }, [localizacao.search])

  useEffect(() => {
    setRecentes(lerRecentes(undefined, escopo))
  }, [escopo])

  useEffect(() => {
    if (pularEspera.current) {
      pularEspera.current = false
      return
    }
    const aceito = termoAceito(texto) ?? ""
    const espera = window.setTimeout(() => {
      setTermo(aceito)
      const destino = caminhoDaBusca(aceito)
      ultimoEnviado.current = destino
      void navegar({ href: destino, replace: true })
    }, ESPERA_DA_BUSCA_MS)
    return () => window.clearTimeout(espera)
  }, [texto, navegar])

  const buscarAgora = (valor: string) => {
    if (valor !== texto) {
      pularEspera.current = true
      setTexto(valor)
    }
    const aceito = termoAceito(valor) ?? ""
    setTermo(aceito)
    const destino = caminhoDaBusca(aceito)
    ultimoEnviado.current = destino
    void navegar({ href: destino, replace: true })
    if (aceito !== "") setRecentes(registrarRecente(aceito, undefined, escopo))
  }

  const abrirResultado = (destino: () => void) => {
    if (termo !== "") setRecentes(registrarRecente(termo, undefined, escopo))
    destino()
  }

  const dados = consulta.data
  const vazioNaBusca =
    dados !== undefined &&
    dados.negocios.length === 0 &&
    dados.perguntas.length === 0 &&
    dados.anuncios.length === 0 &&
    dados.grupos.length === 0 &&
    dados.guia.length === 0

  return (
    <div className="-mx-4 min-w-0">
      <h1 className="sr-only">Busca</h1>
      <header className="vidro sticky top-0 z-20 flex items-center gap-2 px-2 py-2">
        <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={() => ir("inicio")} />
        <CampoBusca
          autoFocus
          valor={texto}
          onChange={setTexto}
          onKeyDown={(evento) => {
            if (evento.key === "Enter" && !evento.nativeEvent.isComposing) buscarAgora(texto)
          }}
          rotulo="Buscar em tudo"
          placeholder="Buscar em tudo"
          className="min-w-0 flex-1"
        />
      </header>

      {texto.trim() === "" && (
        <div className="px-4 pt-4">
          {recentes.length > 0 ? (
            <section aria-label="Buscas recentes">
              <div className="flex items-center justify-between pb-2">
                <h2 className="text-corpo-p font-semibold text-muted-foreground">Recentes</h2>
                <Botao
                  variante="texto"
                  tamanho="p"
                  onClick={() => {
                    limparRecentes(undefined, escopo)
                    setRecentes([])
                  }}
                >
                  Limpar
                </Botao>
              </div>
              <ul className="flex flex-wrap gap-2">
                {recentes.map((recente) => (
                  <li key={recente} className="flex items-center gap-1">
                    <Chip icone="history" onClick={() => buscarAgora(recente)}>
                      {recente}
                    </Chip>
                    <BotaoIcone
                      icone="close"
                      rotulo={`Apagar busca ${recente}`}
                      className="text-muted-foreground"
                      onClick={() => setRecentes(apagarRecente(recente, undefined, escopo))}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="text-corpo-p text-muted-foreground">
              Busque negócios, perguntas, desapegos, grupos e o guia da cidade.
            </p>
          )}
        </div>
      )}

      {texto.trim() !== "" && termo === "" && (
        <p className="px-4 pt-4 text-corpo-p text-muted-foreground">
          Digite ao menos duas letras para buscar.
        </p>
      )}

      {termo !== "" && consulta.isPending && (
        <div className="grid gap-4 px-4 pt-4">
          <Esqueleto variante="linha" />
          <Esqueleto variante="linha" />
        </div>
      )}

      {consulta.isError && (
        <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
      )}

      {termo !== "" && consulta.isSuccess && vazioNaBusca && (
        <Estado
          tipo="vazio"
          ilustracao="busca"
          titulo={TEXTOS.estados.semResultadoBusca(termo)}
          descricao="Tente outra palavra ou veja os negócios da cidade."
          acao="Ver negócios"
          onAcao={() => ir("negocios")}
          className="mx-auto max-w-2xl"
        />
      )}

      {dados !== undefined && !vazioNaBusca && (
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
                    onClick={() => abrirResultado(() => ir("negocio", { id: negocio.id }))}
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
                    onClick={() => abrirResultado(() => ir("pergunta", { id: pergunta.id }))}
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
                    onClick={() => abrirResultado(() => ir("anuncio", { id: anuncio.id }))}
                  />
                ))}
              </Lista>
            </Bloco>
          )}

          {dados.grupos.length > 0 && (
            <Bloco titulo="Grupos">
              <Lista variante="linhas">
                {dados.grupos.map((grupo) => (
                  <LinhaAjuste
                    key={grupo.id}
                    icone="group"
                    titulo={grupo.nome}
                    desc={contar(grupo.membros, "membro", "membros")}
                    onClick={() => abrirResultado(() => ir("grupo", { id: grupo.id }))}
                  />
                ))}
              </Lista>
            </Bloco>
          )}

          {dados.guia.length > 0 && (
            <Bloco titulo="Guia">
              <Lista variante="linhas">
                {dados.guia.map((item) => (
                  <LinhaAjuste
                    key={item.id}
                    icone="menu_book"
                    titulo={item.title}
                    {...(item.detalhe !== null ? { desc: item.detalhe } : {})}
                    onClick={() => abrirResultado(() => ir("verbete", { id: item.id }))}
                  />
                ))}
              </Lista>
            </Bloco>
          )}
        </>
      )}
    </div>
  )
}
