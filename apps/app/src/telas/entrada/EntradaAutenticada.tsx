import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { Botao, ErroDoCampo, Esqueleto, GrupoEscolha, LinhaEscolha } from "@/src/ds"
import { paraServidor } from "@/src/entrada/estado"
import type { Progresso } from "@/src/entrada/estrutura/fluxo"
import { dadosParaProvisionar, passoDaJornada } from "@/src/entrada/jornada"
import {
  esquecerRespostas,
  guardarRespostas,
  mudancasDasRespostas,
  respostasPendentes,
} from "@/src/entrada/respostas-iniciais"
import { encerrarEntrada, provisionar, salvarProgresso } from "@/src/entrada/servidor"
import { Aceite } from "./Aceite"
import { CidadeENome } from "./CidadeENome"
import { Familia } from "./Familia"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"
import { VinculoMilitar } from "./VinculoMilitar"

// O mesmo formulário de Você: só entra para quem pediu o e-mail militar na tela do CPF.
const EmailFuncional = lazy(() =>
  import("../voce/EmailFuncional").then((modulo) => ({ default: modulo.EmailFuncional })),
)

export function EntradaAutenticada({
  escopo,
  progresso,
  conectado,
  atualizar,
  concluir,
  sair,
}: {
  escopo: string
  progresso: Progresso
  conectado: boolean
  atualizar: () => Promise<unknown>
  concluir: () => Promise<void>
  sair: () => void
}) {
  const [rever, setRever] = useState<"vinculo" | "documento" | "cpf" | "confirmado" | null>(null)
  /** pediu o e-mail militar: ele vem logo depois do CPF, que o servidor exige antes */
  const [comEmail, setComEmail] = useState(false)
  const [pronto, setPronto] = useState(false)
  const [nomeFamiliar, setNomeFamiliar] = useState(progresso.nome?.nome ?? "")
  const acao = useAcaoDaEntrada(conectado)
  const passo = passoDaJornada(progresso)
  const noVinculo = passo === "vinculo" || passo === "cpf"
  const tela = noVinculo && rever !== "confirmado" ? (rever ?? passo) : passo

  // As respostas de antes da conta entram no rascunho do servidor uma vez só, depois do aceite.
  const [levando, setLevando] = useState(
    () => !progresso.aceitePendente && respostasPendentes() !== null,
  )
  const levou = useRef(false)

  async function levarRespostas() {
    const respostas = respostasPendentes()
    if (respostas === null) return
    const { precisa } = respostas
    try {
      await salvarProgresso(
        paraServidor({ ...progresso, ...mudancasDasRespostas(respostas), aceitePendente: false }),
      )
    } catch {
      // Sem gravar, a entrada segue e pergunta de novo.
    }
    // daqui em diante só o pedido interessa: a cidade e o vínculo já são do servidor
    esquecerRespostas()
    guardarRespostas({ precisa, escopo })
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: uma vez por conta, na montagem
  useEffect(() => {
    if (!levando || levou.current) return
    levou.current = true
    void levarRespostas()
      .then(atualizar)
      .catch(() => undefined)
      .finally(() => setLevando(false))
  }, [])

  async function salvar(mudancas: Partial<Progresso>) {
    await salvarProgresso(paraServidor({ ...progresso, ...mudancas }))
    await atualizar()
  }

  async function concluirEntrada() {
    await encerrarEntrada()
    await concluir()
  }

  /** O servidor já criou o vínculo: a tela final só espera a entrada fechar e o app abrir. */
  function terminar() {
    setPronto(true)
    void acao.agir(concluirEntrada)
  }

  if (tela === "pronto" || pronto)
    return (
      <MolduraDaEntrada
        passo="pronto"
        titulo="Boas-vindas ao Bivaque"
        descricao="Tudo pronto. Você já pode participar com as famílias da sua cidade."
      >
        <ErroDoCampo>{acao.erro}</ErroDoCampo>
        <Botao
          cheio
          tamanho="g"
          carregando={acao.ocupado}
          disabled={acao.bloqueado}
          onClick={() => void acao.agir(concluirEntrada)}
        >
          {acao.erro ? "Tentar de novo" : "Entrar no Bivaque"}
        </Botao>
      </MolduraDaEntrada>
    )

  if (tela === "aceite")
    return (
      <Aceite
        conectado={conectado}
        aoAceitar={async () => {
          await levarRespostas()
          await atualizar()
        }}
        sair={sair}
      />
    )

  if (levando)
    return (
      <MolduraDaEntrada passo="levando" titulo="Guardando suas respostas">
        <Esqueleto variante="cartao" />
      </MolduraDaEntrada>
    )

  if (tela === "vinculo")
    return (
      <MolduraDaEntrada
        passo={tela}
        titulo="Como você participa?"
        descricao="Só famílias militares participam."
        voltar={sair}
      >
        <GrupoEscolha>
          <LinhaEscolha
            icone="badge"
            titulo="Sou militar"
            descricao="Confirme seu vínculo com o CPF"
            disabled={acao.bloqueado}
            onClick={() =>
              void acao.agir(async () => {
                await salvar({ etapa: "vinculo", convite: false })
                setRever(null)
              })
            }
          />
          <LinhaEscolha
            icone="key"
            titulo="Sou da família"
            descricao="Entre com a Chave Familiar"
            disabled={acao.bloqueado}
            onClick={() =>
              void acao.agir(async () => {
                await salvar({ etapa: "vinculo", convite: true })
                setRever(null)
              })
            }
          />
        </GrupoEscolha>
        <ErroDoCampo>{acao.erro}</ErroDoCampo>
        <p className="text-corpo-p text-muted-foreground">
          Sua unidade militar só aparece se você quiser.
        </p>
      </MolduraDaEntrada>
    )

  if (tela === "chave")
    return (
      <Familia
        conectado={conectado}
        nome={nomeFamiliar}
        setNome={setNomeFamiliar}
        sair={sair}
        voltar={async () => {
          setRever("vinculo")
          await salvar({ etapa: "conta", convite: false })
        }}
        finalizar={terminar}
      />
    )

  if (tela === "cpf" || tela === "documento" || tela === "analise")
    return (
      <VinculoMilitar
        passo={tela}
        conectado={conectado}
        verificacao={progresso.verificacao}
        comEmail={comEmail}
        pedirEmail={() => setComEmail(true)}
        ir={setRever}
        atualizar={atualizar}
        sair={sair}
      />
    )

  if (comEmail && progresso.verificacao === "confirmada")
    return (
      <MolduraDaEntrada
        passo="email-militar"
        titulo="CPF conferido. Falta o e-mail militar"
        descricao="Ele libera tudo de uma vez. Se preferir, faça depois em Você."
      >
        <Suspense fallback={<Esqueleto variante="cartao" />}>
          <EmailFuncional
            escopo={escopo}
            aoConfirmar={() => setComEmail(false)}
            aoRecusarCodigo={() => undefined}
            aoMudarDePasso={() => undefined}
          />
        </Suspense>
        <Botao cheio variante="texto" onClick={() => setComEmail(false)}>
          Agora não
        </Botao>
      </MolduraDaEntrada>
    )

  return (
    <CidadeENome
      passo={tela}
      conectado={conectado}
      progresso={progresso}
      confirmado={rever === "confirmado"}
      voltarVinculo={(confirmado) => setRever(confirmado ? "confirmado" : null)}
      salvar={(mudancas) => salvar({ etapa: "cidade", ...mudancas })}
      finalizar={async (mudancas) => {
        const rascunho = { ...progresso, ...mudancas, etapa: "cidade" as const }
        await salvarProgresso(paraServidor(rascunho))
        await provisionar(dadosParaProvisionar(rascunho))
        terminar()
      }}
    />
  )
}
