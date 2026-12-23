import { useState } from "react"
import { Botao, ErroDoCampo, GrupoEscolha, LinhaEscolha } from "@/src/ds"
import { paraServidor } from "@/src/entrada/estado"
import type { Progresso } from "@/src/entrada/estrutura/fluxo"
import { dadosParaProvisionar, passoDaJornada } from "@/src/entrada/jornada"
import { encerrarEntrada, provisionar, salvarProgresso } from "@/src/entrada/servidor"
import { Aceite } from "./Aceite"
import { CidadeENome } from "./CidadeENome"
import { Familia } from "./Familia"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"
import { VinculoMilitar } from "./VinculoMilitar"

export function EntradaAutenticada({
  progresso,
  conectado,
  atualizar,
  concluir,
  sair,
}: {
  progresso: Progresso
  conectado: boolean
  atualizar: () => Promise<unknown>
  concluir: () => Promise<void>
  sair: (negocios?: boolean) => void
}) {
  const [rever, setRever] = useState<"vinculo" | "documento" | "cpf" | "confirmado" | null>(null)
  const [pronto, setPronto] = useState(false)
  const [nomeFamiliar, setNomeFamiliar] = useState(progresso.nome?.nome ?? "")
  const acao = useAcaoDaEntrada(conectado)
  const passo = passoDaJornada(progresso)
  const noVinculo = passo === "vinculo" || passo === "cpf"
  const tela = noVinculo && rever !== "confirmado" ? (rever ?? passo) : passo

  async function salvar(mudancas: Partial<Progresso>) {
    await salvarProgresso(paraServidor({ ...progresso, ...mudancas }))
    await atualizar()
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
          onClick={() =>
            void acao.agir(async () => {
              await encerrarEntrada()
              await concluir()
            })
          }
        >
          {acao.erro ? "Tentar de novo" : "Entrar no Bivaque"}
        </Botao>
      </MolduraDaEntrada>
    )

  if (tela === "aceite")
    return <Aceite conectado={conectado} atualizar={atualizar} sair={() => sair()} />

  if (tela === "vinculo")
    return (
      <MolduraDaEntrada
        passo={tela}
        titulo="Como você participa?"
        descricao="Só famílias militares participam."
        progresso={{ atual: 3, total: 5 }}
        voltar={() => sair()}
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
        <p className="text-corpo-p text-muted-foreground">Sua unidade militar nunca aparece.</p>
      </MolduraDaEntrada>
    )

  if (tela === "chave")
    return (
      <Familia
        conectado={conectado}
        nome={nomeFamiliar}
        setNome={setNomeFamiliar}
        sair={() => sair(true)}
        voltar={async () => {
          setRever("vinculo")
          await salvar({ etapa: "conta", convite: false })
        }}
        finalizar={() => setPronto(true)}
      />
    )

  if (tela === "cpf" || tela === "documento" || tela === "analise")
    return (
      <VinculoMilitar
        passo={tela}
        conectado={conectado}
        verificacao={progresso.verificacao}
        ir={setRever}
        atualizar={atualizar}
        sair={() => sair()}
      />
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
        setPronto(true)
      }}
    />
  )
}
