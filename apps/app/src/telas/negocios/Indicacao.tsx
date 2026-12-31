import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import { esquecerChamada, type Indicacao, retirarIndicacao } from "@/lib/dados/indicacoes"
import {
  AreaToque,
  Botao,
  Carimbo,
  Confirmacao,
  ErroDoCampo,
  Esqueleto,
  Folha,
  FolhaCabecalho,
  Forma,
  Icon,
  SeloB,
  TEXTOS,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { estadoDaFalha, mensagemDaFalha } from "@/src/negocios/falha"
import {
  acaoDeIndicar,
  type DadosDasIndicacoes,
  diaDaIndicacao,
  type EntradaDaListaDeIndicacoes,
  entradasDaListaDeIndicacoes,
  invalidarDepoisDeEscrever,
  juntarIndicacoes,
  notaDaIndicacao,
  TEXTO_DA_INDICACAO_SEM_NOTA,
  totalDeFamilias,
  useIndicacoes,
} from "@/src/negocios/indicacoes"
import { irParaPerguntar, type Navegar } from "@/src/perguntas/navegacao"
import { escopoDaConta } from "@/src/sessao/cache"
import { FalhaDeLeitura, SemConexao } from "./FalhaDeLeitura"
import { FolhaDaDenuncia, FolhaDaIndicacao } from "./FolhasDaIndicacao"

/** Qual folha da indicação está aberta; a barra da ficha e as falas também abrem. */
export type FolhaDaIndicacaoAberta = "indicar" | "editar" | "quem" | null

function fraseDaSituacao(dados: DadosDasIndicacoes): string {
  if (dados.situacao === "minha") return "Você indicou. Obrigado por ajudar outras famílias."
  if (dados.situacao === "outra-da-familia") return "Sua família já indicou este negócio."
  if (!dados.podeIndicar) return "Sua conta não pode indicar este negócio."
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

/** As notas de outras famílias abrem a página, a primeira em letra grande. */
export function VozesDasFamilias({ negocioId, abrir }: { negocioId: string; abrir: () => void }) {
  const dados = juntarIndicacoes(useIndicacoes(negocioId).data?.pages ?? [])
  if (dados === null) return null
  const falas = entradasDaListaDeIndicacoes(dados.indicacoes)
    .filter((entrada) => entrada.nota !== null && entrada.indicacao.id !== dados.minhaIndicacao?.id)
    .slice(0, 3)
  if (falas.length === 0) return null
  return (
    <section aria-label="O que as famílias contam" className="mb-6">
      {falas.map(({ indicacao, nota, bairro }, i) => (
        <AreaToque key={indicacao.id} onClick={abrir} className="mb-4 block rounded-grande">
          <span
            className={cn(
              "block text-pretty wrap-break-word",
              i === 0 ? "disp text-titulo-2 leading-8" : "text-corpo",
            )}
          >
            “{nota}”
          </span>
          <span className="mt-2 flex items-center gap-1 text-corpo-p font-semibold text-primary">
            {bairro === null ? "Uma família" : `Família de ${bairro}`}, em uma indicação
            <Icon name="arrow_forward" className="text-subtitulo" />
          </span>
        </AreaToque>
      ))}
    </section>
  )
}

/** Quem já indicou: as notas de cada família, com denúncia e a página seguinte. */
export function QuemJaIndicou({
  notas,
  minhaId,
  consulta,
  aoDenunciar,
}: {
  notas: readonly EntradaDaListaDeIndicacoes[]
  minhaId: string | undefined
  consulta: Pick<
    ReturnType<typeof useIndicacoes>,
    "hasNextPage" | "isFetchNextPageError" | "isFetchingNextPage" | "fetchNextPage"
  >
  aoDenunciar: (indicacao: Indicacao) => void
}) {
  const falhou = consulta.isFetchNextPageError
  return (
    <div className="grid gap-2">
      {notas.length > 0 && (
        <ul className="grid gap-2">
          {notas.map((entrada) => (
            <LinhaDaIndicacao
              key={entrada.indicacao.id}
              entrada={entrada}
              propria={minhaId === entrada.indicacao.id}
              aoDenunciar={() => aoDenunciar(entrada.indicacao)}
            />
          ))}
        </ul>
      )}
      {falhou && (
        <p role="alert" className="text-corpo-p text-fechado">
          Não foi possível carregar mais notas.
        </p>
      )}
      {(falhou || consulta.hasNextPage) && (
        <Botao
          variante="texto"
          cheio
          carregando={consulta.isFetchingNextPage}
          textoCarregando="Carregando"
          onClick={() => void consulta.fetchNextPage()}
        >
          {falhou ? TEXTOS.acoes.tentarDeNovo : "Ver mais"}
        </Botao>
      )}
    </div>
  )
}

/** Seção de indicação da ficha: total por família, sua situação, notas e ação de indicar. */
export function SecaoDeIndicacao({
  negocioId,
  negocioNome,
  folha,
  setFolha,
}: {
  negocioId: string
  negocioNome: string
  folha: FolhaDaIndicacaoAberta
  setFolha: (folha: FolhaDaIndicacaoAberta) => void
}) {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const consulta = useIndicacoes(negocioId)
  const [denuncia, setDenuncia] = useState<Indicacao | null>(null)
  const [confirmarRetirada, setConfirmarRetirada] = useState(false)
  const [mensagem, setMensagem] = useState("")
  const [erroDaAcao, setErroDaAcao] = useState("")
  const [retirando, setRetirando] = useState(false)
  const [esquecendo, setEsquecendo] = useState(false)
  const [respondeuQueNao, setRespondeuQueNao] = useState(false)
  const navegar = useNavigate() as unknown as Navegar
  const { pathname, searchStr } = useLocation()

  const semAcesso = consulta.isError && estadoDaFalha(consulta.error) === "sem-permissao"
  const dados =
    semAcesso || consulta.data === undefined ? null : juntarIndicacoes(consulta.data.pages)
  const erroDeLeitura = semAcesso || (consulta.isError && dados === null) ? consulta.error : null
  const semConexao = erroDeLeitura === null && dados === null && consulta.fetchStatus === "paused"
  const carregando = erroDeLeitura === null && !semConexao && dados === null && consulta.isPending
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

  const naoDeu = async () => {
    setEsquecendo(true)
    setErroDaAcao("")
    try {
      await esquecerChamada(negocioId)
      atualizar()
      setRespondeuQueNao(true)
    } catch (falha) {
      setErroDaAcao(mensagemDaFalha(falha, "indicacao"))
    } finally {
      setEsquecendo(false)
    }
  }

  const totalTexto = dados === null ? null : totalDeFamilias(dados.total)
  const acao = acaoDeIndicar(dados)
  const perguntar = acao === "indicar" && dados?.chamou === true
  const minha = dados?.minhaIndicacao ?? null
  const minhaNota = notaDaIndicacao(minha?.nota ?? null)
  const notas = dados === null ? [] : entradasDaListaDeIndicacoes(dados.indicacoes)
  const temQuemVer = notas.length > 0 || consulta.hasNextPage

  return (
    <section aria-label="Indicações" className="mt-10 grid gap-3">
      <h2 className="sr-only">Indicações</h2>

      {mensagem !== "" && (
        <p role="status" className="text-corpo text-foreground">
          {mensagem}
        </p>
      )}
      {respondeuQueNao && !perguntar && (
        <div role="status" className="flex flex-wrap items-center gap-x-2">
          <p className="text-corpo text-foreground">Tudo bem. Quer pedir outra indicação?</p>
          <Botao
            variante="texto"
            onClick={() => void irParaPerguntar({ navegar, origem: `${pathname}${searchStr}` })}
          >
            Perguntar
          </Botao>
        </div>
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
          <span className="relative grid size-12 flex-none place-items-center">
            {dados.situacao === "minha" ? (
              <Carimbo batida={minha?.id ?? "minha"} tamanho={48} />
            ) : (
              <>
                <Forma nome="sol" className="absolute inset-0 size-full text-background" />
                <SeloB className="relative size-6" />
              </>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <b className="block text-corpo font-semibold wrap-break-word">
              {perguntar ? `Deu certo com ${negocioNome}?` : (totalTexto ?? "Ainda sem indicações")}
            </b>
            <p className="mt-0.5 text-corpo-p">
              {perguntar
                ? "Sua resposta ajuda a próxima família a escolher."
                : fraseDaSituacao(dados)}
            </p>
            {minha?.notaOcultada === true && (
              <p className="mt-1 text-corpo-p">
                Sua nota não está mais visível; a indicação continua contando.
              </p>
            )}
            {acao === "indicar" && !dados.podeEscreverNota && (
              <p className="mt-1 text-corpo-p">{TEXTO_DA_INDICACAO_SEM_NOTA}</p>
            )}
            {acao !== null && (
              <Botao
                className="mt-3"
                {...(acao === "editar" ? { icone: "edit" as const } : {})}
                onClick={() => {
                  setMensagem("")
                  setFolha(acao)
                }}
              >
                {acao === "editar"
                  ? "Sua família indicou"
                  : perguntar
                    ? "Deu certo, indico"
                    : "Já usei, indico"}
              </Botao>
            )}
            {perguntar && (
              <Botao
                variante="texto"
                className="mt-3"
                carregando={esquecendo}
                onClick={() => void naoDeu()}
              >
                Não deu
              </Botao>
            )}
            {temQuemVer && (
              <Botao
                variante="texto"
                tamanho="p"
                className="mt-2 -ml-3 flex"
                onClick={() => setFolha("quem")}
              >
                <span className="flex -space-x-2" aria-hidden="true">
                  {["a", "b", "c"].slice(0, dados.total).map((k) => (
                    <SeloB
                      key={k}
                      forma="sol"
                      className="size-6 rounded-pilula bg-secondary p-0.5"
                    />
                  ))}
                </span>
                Quem já indicou
                <Icon name="chevron_right" className="text-subtitulo" />
              </Botao>
            )}
          </div>
        </div>
      )}

      {minha !== null && minhaNota !== null && (
        <figure className="mt-2 border-l-2 border-primary pl-4">
          <blockquote className="text-corpo text-pretty wrap-break-word">“{minhaNota}”</blockquote>
          <figcaption className="mt-2 text-rotulo font-normal text-muted-foreground">
            {diaDaIndicacao(minha.dia)}
            <span className="block">Sua nota aparece sem seu nome</span>
          </figcaption>
        </figure>
      )}

      <Folha aberta={folha === "quem"} onFechar={() => setFolha(null)}>
        <div className="min-h-0 overflow-y-auto pb-6">
          <FolhaCabecalho titulo="Quem já indicou" descricao={negocioNome} />
          <div className="px-6 pt-2">
            <QuemJaIndicou
              notas={notas}
              minhaId={minha?.id}
              consulta={consulta}
              aoDenunciar={(indicacao) => {
                setFolha(null)
                setDenuncia(indicacao)
              }}
            />
          </div>
        </div>
      </Folha>

      <FolhaDaIndicacao
        aberta={folha === "indicar" || folha === "editar"}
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
