import { Botao, Esqueleto, Etiqueta, Lista, TEXTOS } from "@/src/ds"
import { estadoDaFalha } from "@/src/negocios/falha"
import { rotuloDaCategoriaDaSugestao, rotuloDaSituacaoDaSugestao } from "@/src/negocios/sugestao"
import { juntarSugestoes, useMinhasSugestoes } from "@/src/negocios/sugestoes"
import { FalhaDeLeitura, SemConexao } from "./FalhaDeLeitura"

/** As próprias sugestões: nome, categoria, bairro e "Recebida" ou "Analisada". */
export function MinhasSugestoes() {
  const consulta = useMinhasSugestoes()
  const semAcesso = consulta.isError && estadoDaFalha(consulta.error) === "sem-permissao"
  const dados =
    semAcesso || consulta.data === undefined ? null : juntarSugestoes(consulta.data.pages)
  const erroDeLeitura = semAcesso || (consulta.isError && dados === null) ? consulta.error : null
  const semConexao = erroDeLeitura === null && dados === null && consulta.fetchStatus === "paused"
  const carregando = erroDeLeitura === null && !semConexao && dados === null && consulta.isPending
  const erroDePagina = dados !== null && consulta.isFetchNextPageError && !semAcesso
  const temMais = dados !== null && consulta.hasNextPage && !semAcesso && !erroDePagina
  const sugestoes = dados?.sugestoes ?? []

  return (
    <section aria-label="Suas sugestões" className="grid gap-3">
      <h2 className="disp text-titulo-2">Suas sugestões</h2>

      {carregando && <Esqueleto variante="linha" />}

      {semConexao && (
        <SemConexao tentar={() => void consulta.refetch()} className="rounded-folha bg-card" />
      )}

      {erroDeLeitura !== null && (
        <FalhaDeLeitura
          erro={erroDeLeitura}
          tentar={() => void consulta.refetch()}
          acao="sugestoes"
          tituloSemPermissao="Não foi possível ver suas sugestões"
          className="rounded-folha bg-card"
        />
      )}

      {dados !== null && sugestoes.length === 0 && (
        <p className="text-corpo text-muted-foreground">Você ainda não sugeriu nenhum negócio.</p>
      )}

      {sugestoes.length > 0 && (
        <Lista variante="linhas">
          {sugestoes.map((sugestao) => (
            <div
              key={sugestao.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
            >
              <div className="min-w-0">
                <b className="block text-corpo font-semibold wrap-break-word">{sugestao.nome}</b>
                <span className="block text-corpo-p text-muted-foreground wrap-break-word">
                  {rotuloDaCategoriaDaSugestao(sugestao.categoria)} · {sugestao.bairro}
                </span>
              </div>
              <Etiqueta tom={sugestao.situacao === "analisada" ? "ceu" : "contorno"}>
                {rotuloDaSituacaoDaSugestao(sugestao.situacao)}
              </Etiqueta>
            </div>
          ))}
        </Lista>
      )}

      {erroDePagina && (
        <p role="alert" className="text-corpo-p text-fechado">
          Não foi possível carregar mais sugestões.
        </p>
      )}

      {temMais && (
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

      {erroDePagina && (
        <Botao
          variante="texto"
          cheio
          carregando={consulta.isFetchingNextPage}
          textoCarregando="Carregando"
          onClick={() => void consulta.fetchNextPage()}
        >
          {TEXTOS.acoes.tentarDeNovo}
        </Botao>
      )}
    </section>
  )
}
