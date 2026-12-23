import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import { type Indicacao, retirarIndicacao } from "@/lib/dados/indicacoes"
import { Botao, Confirmacao, ErroDoCampo, Esqueleto, SeloB, TEXTOS } from "@/src/ds"
import { estadoDaFalha, mensagemDaFalha } from "@/src/negocios/falha"
import {
  type DadosDasIndicacoes,
  type EntradaDaListaDeIndicacoes,
  entradasDaListaDeIndicacoes,
  invalidarDepoisDeEscrever,
  juntarIndicacoes,
  TEXTO_DA_INDICACAO_SEM_NOTA,
  totalDeFamilias,
  useIndicacoes,
} from "@/src/negocios/indicacoes"
import { escopoDaConta } from "@/src/sessao/cache"
import { FalhaDeLeitura, SemConexao } from "./FalhaDeLeitura"
import { FolhaDaDenuncia, FolhaDaIndicacao } from "./FolhasDaIndicacao"

type FolhaDaSecao = "indicar" | "editar" | null

function fraseDaSituacao(dados: DadosDasIndicacoes): string {
  if (dados.situacao === "minha") {
    return "Sua família indicou este negócio. Obrigado por ajudar outras famílias."
  }
  if (dados.situacao === "outra-da-familia") return "Sua família já indicou este negócio."
  if (!dados.podeIndicar) return "Sua conta não pode indicar este negócio."
  if (dados.total === 0) return "Já contratou? Seja a primeira família a indicar."
  return "Já foi atendido aqui? Sua indicação ajuda outras famílias."
}

function LinhaDaIndicacao({
  entrada,
  propria,
  aoDenunciar,
}: {
  entrada: EntradaDaListaDeIndicacoes
  propria: boolean
  aoDenunciar: () => void
}) {
  const { nota, bairro, dia } = entrada
  if (nota === null) {
    return (
      <li className="rounded-folha bg-card p-4">
        <p className="text-corpo break-words">
          Uma família{bairro === null ? "" : ` de ${bairro}`} indica
        </p>
        {dia !== "" && <p className="mt-1 text-corpo-p text-muted-foreground">{dia}</p>}
      </li>
    )
  }
  return (
    <li className="rounded-folha bg-card p-4">
      <p className="text-corpo break-words whitespace-pre-line">{nota}</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-corpo-p text-muted-foreground">
          {bairro !== null && <span>Família de {bairro}</span>}
          {bairro !== null && dia !== "" && <span> · </span>}
          {dia !== "" && <span>{dia}</span>}
        </p>
        {!propria && (
          <Botao variante="texto" tamanho="p" onClick={aoDenunciar}>
            Denunciar
          </Botao>
        )}
      </div>
    </li>
  )
}

/** Seção de indicação da ficha: total por família, sua situação, notas e ação de indicar. */
export function SecaoDeIndicacao({
  negocioId,
  negocioNome,
}: {
  negocioId: string
  negocioNome: string
}) {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const consulta = useIndicacoes(negocioId)
  const [folha, setFolha] = useState<FolhaDaSecao>(null)
  const [denuncia, setDenuncia] = useState<Indicacao | null>(null)
  const [confirmarRetirada, setConfirmarRetirada] = useState(false)
  const [mensagem, setMensagem] = useState("")
  const [erroDaAcao, setErroDaAcao] = useState("")
  const [retirando, setRetirando] = useState(false)

  const semAcesso = consulta.isError && estadoDaFalha(consulta.error) === "sem-permissao"
  const dados =
    semAcesso || consulta.data === undefined ? null : juntarIndicacoes(consulta.data.pages)
  const erroDeLeitura = semAcesso || (consulta.isError && dados === null) ? consulta.error : null
  const semConexao = erroDeLeitura === null && dados === null && consulta.fetchStatus === "paused"
  const carregando = erroDeLeitura === null && !semConexao && dados === null && consulta.isPending
  const erroDeNotas = dados !== null && consulta.isFetchNextPageError && !semAcesso
  const temMaisNotas =
    dados !== null && consulta.hasNextPage && !semAcesso && !consulta.isFetchNextPageError

  const atualizar = () => invalidarDepoisDeEscrever(cliente, escopo, negocioId)
  const concluir = (texto: string) => {
    setMensagem(texto)
    setErroDaAcao("")
    atualizar()
  }

  const retirar = async () => {
    if (retirando) return
    setRetirando(true)
    setErroDaAcao("")
    setMensagem("")
    try {
      await retirarIndicacao(negocioId)
      concluir("Indicação retirada.")
    } catch (falha) {
      setErroDaAcao(mensagemDaFalha(falha, "indicacao"))
      if (falha instanceof FalhaDaApi && falha.codigo === "conflito") atualizar()
    } finally {
      setRetirando(false)
    }
  }

  const totalTexto = dados === null ? null : totalDeFamilias(dados.total)
  const podeIndicarAgora = dados?.situacao === "nenhuma" && dados.podeIndicar
  const podeEditarMinha =
    dados?.situacao === "minha" && dados.podeEditar && dados.minhaIndicacao !== null
  const notas = dados === null ? [] : entradasDaListaDeIndicacoes(dados.indicacoes)

  return (
    <section aria-label="Indicações" className="grid gap-3">
      <h2 className="disp text-titulo-2">Indicações</h2>

      {mensagem !== "" && (
        <p role="status" className="text-corpo text-foreground">
          {mensagem}
        </p>
      )}
      {erroDaAcao !== "" && <ErroDoCampo>{erroDaAcao}</ErroDoCampo>}

      {carregando && <Esqueleto variante="cartao" className="rounded-folha" />}

      {semConexao && (
        <SemConexao tentar={() => void consulta.refetch()} className="rounded-folha bg-card" />
      )}

      {erroDeLeitura !== null && (
        <FalhaDeLeitura
          erro={erroDeLeitura}
          tentar={() => void consulta.refetch()}
          acao="indicacao"
          tituloSemPermissao="Não foi possível ver as indicações"
          className="rounded-folha bg-card"
        />
      )}

      {dados !== null && (
        <div className="flex items-start gap-3 rounded-folha bg-secondary p-4 text-secondary-foreground">
          <span className="grid size-12 flex-none place-items-center">
            <SeloB forma="sol" className="size-8" />
          </span>
          <div className="grid min-w-0 flex-1 gap-1">
            <b className="text-corpo font-semibold">
              {totalTexto ?? "Nenhuma família indicou ainda"}
            </b>
            <p className="text-corpo-p">{fraseDaSituacao(dados)}</p>
            {dados.minhaIndicacao?.notaOcultada === true && (
              <p className="text-corpo-p">
                Sua nota não está mais visível; a indicação continua contando.
              </p>
            )}
            {podeIndicarAgora && !dados.podeEscreverNota && (
              <p className="text-corpo-p">{TEXTO_DA_INDICACAO_SEM_NOTA}</p>
            )}
            {podeIndicarAgora && (
              <Botao
                icone="add"
                className="mt-2 justify-self-start"
                onClick={() => {
                  setMensagem("")
                  setFolha("indicar")
                }}
              >
                Indicar
              </Botao>
            )}
            {podeEditarMinha && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Botao
                  variante="tonal"
                  icone="edit"
                  onClick={() => {
                    setMensagem("")
                    setFolha("editar")
                  }}
                >
                  Editar indicação
                </Botao>
                <Botao variante="texto" onClick={() => setConfirmarRetirada(true)}>
                  Retirar indicação
                </Botao>
              </div>
            )}
          </div>
        </div>
      )}

      {dados !== null && (notas.length > 0 || temMaisNotas || erroDeNotas) && (
        <div className="grid gap-2">
          <h3 className="text-corpo-p font-semibold text-muted-foreground">Quem já indicou</h3>
          {notas.length > 0 && (
            <ul className="grid gap-2">
              {notas.map((entrada) => (
                <LinhaDaIndicacao
                  key={entrada.indicacao.id}
                  entrada={entrada}
                  propria={dados.minhaIndicacao?.id === entrada.indicacao.id}
                  aoDenunciar={() => setDenuncia(entrada.indicacao)}
                />
              ))}
            </ul>
          )}
          {erroDeNotas && (
            <p role="alert" className="text-corpo-p text-fechado">
              Não foi possível carregar mais notas.
            </p>
          )}
          {temMaisNotas && (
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
          {erroDeNotas && (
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
        </div>
      )}

      <FolhaDaIndicacao
        aberta={folha !== null}
        onFechar={() => setFolha(null)}
        negocioId={negocioId}
        negocioNome={negocioNome}
        editando={folha === "editar"}
        minha={dados?.minhaIndicacao ?? null}
        podeEscreverNota={dados?.podeEscreverNota === true}
        aoConcluir={(texto) => {
          setFolha(null)
          concluir(texto)
        }}
        aoPedirRetirada={() => {
          setFolha(null)
          setConfirmarRetirada(true)
        }}
        aoAtualizar={atualizar}
      />

      <FolhaDaDenuncia
        negocioId={negocioId}
        alvo={denuncia}
        onFechar={() => setDenuncia(null)}
        aoConcluir={(texto) => {
          setDenuncia(null)
          concluir(texto)
        }}
      />

      <Confirmacao
        aberta={confirmarRetirada}
        alterar={setConfirmarRetirada}
        titulo="Retirar sua indicação?"
        detalhe="Ela deixa de contar para este negócio e sua nota sai da página. Você pode indicar de novo depois."
        aceitar="Retirar"
        manter="Manter"
        executar={() => void retirar()}
      />
    </section>
  )
}
