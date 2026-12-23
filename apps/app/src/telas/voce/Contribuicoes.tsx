import { useNavigate } from "@tanstack/react-router"
import { caminhoComParametros, rotaPorNome } from "@/lib/navegacao/rotas"
import { rotuloDaSituacao, rotuloDoPreco } from "@/src/desapegos/anuncio"
import { Botao, contar, Esqueleto, LinhaAjuste, Lista } from "@/src/ds"
import { rotuloDaCategoriaDaSugestao, rotuloDaSituacaoDaSugestao } from "@/src/negocios/sugestao"
import {
  desapegosDosMeus,
  perguntasDasMinhas,
  sugestoesDasMinhas,
  useMeusDesapegos,
  useMinhasPerguntas,
  useMinhasSugestoesDeNegocio,
} from "@/src/voce/consulta"
import { telaDaLeitura } from "@/src/voce/falha"
import { AvisoDeReleitura, FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"

const TITULO = "disp text-titulo-3"

function VerMais({
  temMais,
  carregando,
  erro,
  buscar,
}: {
  temMais: boolean
  carregando: boolean
  erro: boolean
  buscar: () => void
}) {
  if (erro) {
    return (
      <div role="alert" className="grid gap-1">
        <p className="text-corpo-p text-fechado">Não foi possível carregar mais. Tente de novo.</p>
        <Botao
          variante="texto"
          cheio
          carregando={carregando}
          textoCarregando="Carregando"
          onClick={buscar}
        >
          Tentar de novo
        </Botao>
      </div>
    )
  }
  if (!temMais) return null
  return (
    <Botao
      variante="texto"
      cheio
      carregando={carregando}
      textoCarregando="Carregando"
      onClick={buscar}
    >
      Ver mais
    </Botao>
  )
}

function SecaoDePerguntas() {
  const consulta = useMinhasPerguntas()
  const navegar = useNavigate()
  const tela = telaDaLeitura(consulta)
  const itens = consulta.data === undefined ? [] : perguntasDasMinhas(consulta.data.pages)
  const abrir = (id: string) => {
    const caminho = caminhoComParametros("pergunta", { id })
    if (caminho !== null) void navegar({ href: caminho })
  }
  return (
    <section aria-labelledby="titulo-contribuicoes-perguntas" className="grid gap-2">
      <h2 id="titulo-contribuicoes-perguntas" className={TITULO}>
        Perguntas
      </h2>
      {tela === "carregando" && <Esqueleto variante="cartao" />}
      {tela === "sem-permissao" && (
        <SemPermissaoDaSecao
          titulo="Não foi possível carregar suas perguntas"
          erro={consulta.error}
          acao="contribuicoes"
        />
      )}
      {tela === "sem-conexao" && <SemConexaoDaSecao tentar={() => void consulta.refetch()} />}
      {(tela === "erro" || tela === "indisponivel") && (
        <FalhaDaSecao
          titulo="Suas perguntas não carregaram"
          erro={consulta.error}
          acao="contribuicoes"
          tentar={() => void consulta.refetch()}
        />
      )}
      {tela === "dados" && (
        <>
          {consulta.isError && (
            <AvisoDeReleitura
              texto="Não foi possível reler suas perguntas."
              tentar={() => void consulta.refetch()}
            />
          )}
          {itens.length === 0 ? (
            <div className="rounded-folha bg-card px-4 py-6 text-center">
              <p className="text-corpo text-muted-foreground">
                Você ainda não perguntou para as famílias da cidade.
              </p>
              <Botao className="mt-3" onClick={() => void navegar({ href: "/perguntar" })}>
                Fazer uma pergunta
              </Botao>
            </div>
          ) : (
            <Lista variante="linhas" className="mx-0">
              {itens.map((pergunta) => (
                <LinhaAjuste
                  key={pergunta.id}
                  icone="forum"
                  titulo={pergunta.titulo}
                  desc={[
                    pergunta.resolvida ? "Resolvida" : null,
                    pergunta.respostas === 0
                      ? "Sem resposta ainda"
                      : contar(pergunta.respostas, "resposta", "respostas"),
                  ]
                    .filter((parte): parte is string => parte !== null)
                    .join(" · ")}
                  onClick={() => abrir(pergunta.id)}
                />
              ))}
            </Lista>
          )}
          <VerMais
            temMais={consulta.hasNextPage}
            carregando={consulta.isFetchingNextPage}
            erro={consulta.isFetchNextPageError}
            buscar={() => void consulta.fetchNextPage()}
          />
        </>
      )}
    </section>
  )
}

function SecaoDeDesapegos() {
  const consulta = useMeusDesapegos()
  const navegar = useNavigate()
  const tela = telaDaLeitura(consulta)
  const itens = consulta.data === undefined ? [] : desapegosDosMeus(consulta.data.pages)
  const abrir = (id: string) => {
    const caminho = caminhoComParametros("anuncio", { id })
    if (caminho !== null) void navegar({ href: caminho })
  }
  return (
    <section aria-labelledby="titulo-contribuicoes-desapegos" className="grid gap-2">
      <h2 id="titulo-contribuicoes-desapegos" className={TITULO}>
        Desapegos
      </h2>
      {tela === "carregando" && <Esqueleto variante="cartao" />}
      {tela === "sem-permissao" && (
        <SemPermissaoDaSecao
          titulo="Não foi possível carregar seus desapegos"
          erro={consulta.error}
          acao="contribuicoes"
        />
      )}
      {tela === "sem-conexao" && <SemConexaoDaSecao tentar={() => void consulta.refetch()} />}
      {(tela === "erro" || tela === "indisponivel") && (
        <FalhaDaSecao
          titulo="Seus desapegos não carregaram"
          erro={consulta.error}
          acao="contribuicoes"
          tentar={() => void consulta.refetch()}
        />
      )}
      {tela === "dados" && (
        <>
          {consulta.isError && (
            <AvisoDeReleitura
              texto="Não foi possível reler seus desapegos."
              tentar={() => void consulta.refetch()}
            />
          )}
          {itens.length === 0 ? (
            <div className="rounded-folha bg-card px-4 py-6 text-center">
              <p className="text-corpo text-muted-foreground">
                Você ainda não anunciou nenhum desapego.
              </p>
              <Botao className="mt-3" onClick={() => void navegar({ href: "/anunciar" })}>
                Anunciar um desapego
              </Botao>
            </div>
          ) : (
            <Lista variante="linhas" className="mx-0">
              {itens.map((anuncio) => (
                <LinhaAjuste
                  key={anuncio.id}
                  icone="sell"
                  titulo={anuncio.titulo}
                  desc={[
                    rotuloDoPreco(anuncio.precoCents),
                    rotuloDaSituacao(anuncio) ?? "Disponível",
                  ].join(" · ")}
                  onClick={() => abrir(anuncio.id)}
                />
              ))}
            </Lista>
          )}
          <VerMais
            temMais={consulta.hasNextPage}
            carregando={consulta.isFetchingNextPage}
            erro={consulta.isFetchNextPageError}
            buscar={() => void consulta.fetchNextPage()}
          />
        </>
      )}
    </section>
  )
}

function SecaoDeSugestoes() {
  const consulta = useMinhasSugestoesDeNegocio()
  const navegar = useNavigate()
  const tela = telaDaLeitura(consulta)
  const itens = consulta.data === undefined ? [] : sugestoesDasMinhas(consulta.data.pages)
  const destino = rotaPorNome("sugerir-negocio")?.caminho ?? "/negocios/sugerir"
  return (
    <section aria-labelledby="titulo-contribuicoes-sugestoes" className="grid gap-2">
      <h2 id="titulo-contribuicoes-sugestoes" className={TITULO}>
        Sugestões de negócio
      </h2>
      {tela === "carregando" && <Esqueleto variante="cartao" />}
      {tela === "sem-permissao" && (
        <SemPermissaoDaSecao
          titulo="Não foi possível carregar suas sugestões"
          erro={consulta.error}
          acao="contribuicoes"
        />
      )}
      {tela === "sem-conexao" && <SemConexaoDaSecao tentar={() => void consulta.refetch()} />}
      {(tela === "erro" || tela === "indisponivel") && (
        <FalhaDaSecao
          titulo="Suas sugestões não carregaram"
          erro={consulta.error}
          acao="contribuicoes"
          tentar={() => void consulta.refetch()}
        />
      )}
      {tela === "dados" && (
        <>
          {consulta.isError && (
            <AvisoDeReleitura
              texto="Não foi possível reler suas sugestões."
              tentar={() => void consulta.refetch()}
            />
          )}
          {itens.length === 0 ? (
            <div className="rounded-folha bg-card px-4 py-6 text-center">
              <p className="text-corpo text-muted-foreground">
                Você ainda não sugeriu nenhum negócio.
              </p>
              <Botao className="mt-3" onClick={() => void navegar({ href: destino })}>
                Sugerir um negócio
              </Botao>
            </div>
          ) : (
            <Lista variante="linhas" className="mx-0">
              {itens.map((sugestao) => (
                <LinhaAjuste
                  key={sugestao.id}
                  icone="storefront"
                  titulo={sugestao.nome}
                  desc={[
                    rotuloDaCategoriaDaSugestao(sugestao.categoria),
                    sugestao.bairro,
                    rotuloDaSituacaoDaSugestao(sugestao.situacao),
                  ]
                    .filter((parte) => parte !== "")
                    .join(" · ")}
                  onClick={() => void navegar({ href: destino })}
                />
              ))}
            </Lista>
          )}
          <VerMais
            temMais={consulta.hasNextPage}
            carregando={consulta.isFetchingNextPage}
            erro={consulta.isFetchNextPageError}
            buscar={() => void consulta.fetchNextPage()}
          />
        </>
      )}
    </section>
  )
}

/** Minhas contribuições (`/voce?opcao=contribuicoes`): perguntas, desapegos e sugestões. */
export function Contribuicoes() {
  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
      <h1 className="disp text-titulo-2">Minhas contribuições</h1>
      <SecaoDePerguntas />
      <SecaoDeDesapegos />
      <SecaoDeSugestoes />
    </div>
  )
}
