import { useNavigate } from "@tanstack/react-router"
import { useEffect } from "react"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { rotuloDoPreco } from "@/src/desapegos/anuncio"
import { Botao, Esqueleto, LinhaAjuste, Lista } from "@/src/ds"
import { rotuloDaCategoriaDoGuia } from "@/src/guia/categorias"
import { useGuiaSalvosDaConta } from "@/src/guia/consulta"
import {
  desapegosSalvosDaConta,
  negociosSalvosDaConta,
  useDesapegosSalvosDaConta,
  useNegociosSalvosDaConta,
  usePerguntasSalvasDaConta,
} from "@/src/voce/consulta"
import { telaDaLeitura } from "@/src/voce/falha"
import { AvisoDeReleitura, FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { LayoutDeVoce } from "./LayoutDeVoce"

const TITULO = "disp text-titulo-3"

function VazioComSaida({ texto, acao, destino }: { texto: string; acao: string; destino: string }) {
  const navegar = useNavigate()
  return (
    <div className="rounded-folha bg-card px-4 py-6 text-center">
      <p className="text-corpo text-muted-foreground">{texto}</p>
      <Botao className="mt-3" onClick={() => void navegar({ href: destino })}>
        {acao}
      </Botao>
    </div>
  )
}

function PerguntasSalvas() {
  const consulta = usePerguntasSalvasDaConta()
  const navegar = useNavigate()
  const tela = telaDaLeitura(consulta)
  const abrir = (id: string) => {
    const caminho = caminhoComParametros("pergunta", { id })
    if (caminho !== null) void navegar({ href: caminho })
  }
  return (
    <section aria-labelledby="titulo-salvos-perguntas" className="grid gap-2">
      <h2 id="titulo-salvos-perguntas" className={TITULO}>
        Perguntas
      </h2>
      {tela === "carregando" && <Esqueleto variante="cartao" />}
      {tela === "sem-permissao" && (
        <SemPermissaoDaSecao
          titulo="Não foi possível carregar suas perguntas salvas"
          erro={consulta.error}
          acao="salvos"
        />
      )}
      {tela === "sem-conexao" && <SemConexaoDaSecao tentar={() => void consulta.refetch()} />}
      {(tela === "erro" || tela === "indisponivel") && (
        <FalhaDaSecao
          titulo="Suas perguntas salvas não carregaram"
          erro={consulta.error}
          acao="salvos"
          tentar={() => void consulta.refetch()}
        />
      )}
      {tela === "dados" && consulta.data !== undefined && (
        <>
          {consulta.isError && (
            <AvisoDeReleitura
              texto="Não foi possível reler suas perguntas salvas."
              tentar={() => void consulta.refetch()}
            />
          )}
          {consulta.data.length === 0 ? (
            <VazioComSaida
              texto="Você ainda não salvou perguntas. Ao salvar, as respostas novas aparecem aqui."
              acao="Ver a Comunidade"
              destino="/comunidade"
            />
          ) : (
            <Lista variante="linhas" className="mx-0">
              {consulta.data.map((pergunta) => (
                <LinhaAjuste
                  key={pergunta.id}
                  icone="forum"
                  titulo={pergunta.titulo}
                  desc={[pergunta.assunto, pergunta.resolvida ? "Resolvida" : null]
                    .filter((parte): parte is string => parte !== null && parte !== "")
                    .join(" · ")}
                  onClick={() => abrir(pergunta.id)}
                />
              ))}
            </Lista>
          )}
        </>
      )}
    </section>
  )
}

function DesapegosSalvos() {
  const consulta = useDesapegosSalvosDaConta()
  const navegar = useNavigate()
  const tela = telaDaLeitura(consulta)
  const itens = consulta.data === undefined ? [] : desapegosSalvosDaConta(consulta.data.pages)
  const abrir = (id: string) => {
    const caminho = caminhoComParametros("anuncio", { id })
    if (caminho !== null) void navegar({ href: caminho })
  }
  return (
    <section aria-labelledby="titulo-salvos-desapegos" className="grid gap-2">
      <h2 id="titulo-salvos-desapegos" className={TITULO}>
        Desapegos
      </h2>
      {tela === "carregando" && <Esqueleto variante="cartao" />}
      {tela === "sem-permissao" && (
        <SemPermissaoDaSecao
          titulo="Não foi possível carregar seus desapegos salvos"
          erro={consulta.error}
          acao="salvos"
        />
      )}
      {tela === "sem-conexao" && <SemConexaoDaSecao tentar={() => void consulta.refetch()} />}
      {(tela === "erro" || tela === "indisponivel") && (
        <FalhaDaSecao
          titulo="Seus desapegos salvos não carregaram"
          erro={consulta.error}
          acao="salvos"
          tentar={() => void consulta.refetch()}
        />
      )}
      {tela === "dados" && (
        <>
          {consulta.isError && (
            <AvisoDeReleitura
              texto="Não foi possível reler seus desapegos salvos."
              tentar={() => void consulta.refetch()}
            />
          )}
          {consulta.isFetchNextPageError && (
            <div role="alert" className="grid gap-1">
              <p className="text-corpo-p text-fechado">
                Não foi possível carregar mais desapegos salvos. Tente de novo.
              </p>
              <Botao
                variante="texto"
                cheio
                carregando={consulta.isFetchingNextPage}
                textoCarregando="Carregando"
                onClick={() => void consulta.fetchNextPage()}
              >
                Tentar de novo
              </Botao>
            </div>
          )}
          {itens.length > 0 ? (
            <Lista variante="linhas" className="mx-0">
              {itens.map((anuncio) => (
                <LinhaAjuste
                  key={anuncio.id}
                  icone="sell"
                  titulo={anuncio.titulo}
                  desc={rotuloDoPreco(anuncio.precoCents)}
                  onClick={() => abrir(anuncio.id)}
                />
              ))}
            </Lista>
          ) : consulta.isFetchNextPageError ? null : !consulta.hasNextPage ? (
            <VazioComSaida
              texto="Você ainda não salvou desapegos."
              acao="Ver desapegos"
              destino="/comunidade?aba=desapegos"
            />
          ) : null}
          {!consulta.isFetchNextPageError && consulta.hasNextPage && (
            <Botao
              variante="texto"
              cheio
              carregando={consulta.isFetchingNextPage}
              textoCarregando="Carregando"
              onClick={() => void consulta.fetchNextPage()}
            >
              Ver mais
            </Botao>
          )}
        </>
      )}
    </section>
  )
}

function NegociosSalvos() {
  const consulta = useNegociosSalvosDaConta()
  const navegar = useNavigate()
  const tela = telaDaLeitura(consulta)
  const itens = consulta.data === undefined ? [] : negociosSalvosDaConta(consulta.data.pages)
  const podePercorrer =
    consulta.hasNextPage &&
    !consulta.isFetching &&
    !consulta.isFetchingNextPage &&
    !consulta.isFetchNextPageError &&
    consulta.fetchStatus !== "paused"

  useEffect(() => {
    if (!podePercorrer) return
    void consulta.fetchNextPage().catch(() => {})
  }, [podePercorrer, consulta.fetchNextPage])

  const abrir = (id: string) => {
    const caminho = caminhoComParametros("negocio", { id })
    if (caminho !== null) void navegar({ href: caminho })
  }
  const procurando =
    tela === "dados" && consulta.hasNextPage && itens.length === 0 && !consulta.isFetchNextPageError
  return (
    <section aria-labelledby="titulo-salvos-negocios" className="grid gap-2">
      <h2 id="titulo-salvos-negocios" className={TITULO}>
        Negócios
      </h2>
      {(tela === "carregando" || procurando) && <Esqueleto variante="cartao" />}
      {tela === "sem-permissao" && (
        <SemPermissaoDaSecao
          titulo="Não foi possível carregar seus negócios salvos"
          erro={consulta.error}
          acao="salvos"
        />
      )}
      {tela === "sem-conexao" && <SemConexaoDaSecao tentar={() => void consulta.refetch()} />}
      {(tela === "erro" || tela === "indisponivel") && (
        <FalhaDaSecao
          titulo="Seus negócios salvos não carregaram"
          erro={consulta.error}
          acao="salvos"
          tentar={() => void consulta.refetch()}
        />
      )}
      {tela === "dados" && !procurando && (
        <>
          {consulta.isError && (
            <AvisoDeReleitura
              texto="Não foi possível reler seus negócios salvos."
              tentar={() => void consulta.refetch()}
            />
          )}
          {itens.length > 0 ? (
            <Lista variante="linhas" className="mx-0">
              {itens.map((negocio) => (
                <LinhaAjuste
                  key={negocio.id}
                  icone="storefront"
                  titulo={negocio.nome}
                  desc={negocio.categoriaNome}
                  onClick={() => abrir(negocio.id)}
                />
              ))}
            </Lista>
          ) : consulta.isFetchNextPageError ? (
            <div role="alert" className="grid gap-1">
              <p className="text-corpo-p text-fechado">
                Não foi possível carregar mais negócios salvos. Tente de novo.
              </p>
              <Botao
                variante="texto"
                cheio
                carregando={consulta.isFetchingNextPage}
                textoCarregando="Carregando"
                onClick={() => void consulta.fetchNextPage()}
              >
                Tentar de novo
              </Botao>
            </div>
          ) : consulta.hasNextPage ? null : (
            <VazioComSaida
              texto="Você ainda não salvou negócios."
              acao="Ver negócios"
              destino="/negocios"
            />
          )}
          {consulta.isFetchNextPageError && itens.length > 0 && (
            <p role="alert" className="text-corpo-p text-fechado">
              Não foi possível carregar mais negócios salvos. Tente de novo.
            </p>
          )}
        </>
      )}
    </section>
  )
}

/** Referências do Guia que a pessoa guardou, na ordem em que salvou. */
export function GuiaSalvos() {
  const consulta = useGuiaSalvosDaConta()
  const navegar = useNavigate()
  const tela = telaDaLeitura(consulta)
  const abrir = (id: string) => {
    const caminho = caminhoComParametros("verbete", { id })
    if (caminho !== null) void navegar({ href: caminho })
  }
  return (
    <section aria-labelledby="titulo-salvos-guia" className="grid gap-2">
      <h2 id="titulo-salvos-guia" className={TITULO}>
        Guia
      </h2>
      {tela === "carregando" && <Esqueleto variante="cartao" />}
      {tela === "sem-permissao" && (
        <SemPermissaoDaSecao
          titulo="Não foi possível carregar suas referências do Guia"
          erro={consulta.error}
          acao="salvos"
        />
      )}
      {tela === "sem-conexao" && <SemConexaoDaSecao tentar={() => void consulta.refetch()} />}
      {(tela === "erro" || tela === "indisponivel") && (
        <FalhaDaSecao
          titulo="Suas referências do Guia não carregaram"
          erro={consulta.error}
          acao="salvos"
          tentar={() => void consulta.refetch()}
        />
      )}
      {tela === "dados" && consulta.data !== undefined && (
        <>
          {consulta.isError && (
            <AvisoDeReleitura
              texto="Não foi possível reler suas referências do Guia."
              tentar={() => void consulta.refetch()}
            />
          )}
          {consulta.data.length === 0 ? (
            <VazioComSaida
              texto="Você ainda não salvou referências do Guia."
              acao="Ver o Guia"
              destino="/guia"
            />
          ) : (
            <Lista variante="linhas" className="mx-0">
              {consulta.data.map((entrada) => (
                <LinhaAjuste
                  key={entrada.id}
                  icone="menu_book"
                  titulo={entrada.nome}
                  desc={rotuloDaCategoriaDoGuia(entrada.categoria)}
                  onClick={() => abrir(entrada.id)}
                />
              ))}
            </Lista>
          )}
        </>
      )}
    </section>
  )
}

/** Salvos (`/salvos`): perguntas seguidas, desapegos, negócios e o Guia guardados. */
export function Salvos() {
  return (
    <LayoutDeVoce comVoltar>
      <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
        <header className="grid gap-1">
          <h1 className="disp text-titulo-2">Salvos</h1>
          <p className="text-corpo text-muted-foreground">
            Perguntas, desapegos, negócios e referências do Guia que você guardou.
          </p>
        </header>
        <PerguntasSalvas />
        <DesapegosSalvos />
        <NegociosSalvos />
        <GuiaSalvos />
      </div>
    </LayoutDeVoce>
  )
}
