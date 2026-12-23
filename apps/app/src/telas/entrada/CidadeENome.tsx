import { useEffect, useState } from "react"
import { Avatar, Botao, Campo, Entrada, ErroDoCampo, Selecao } from "@/src/ds"
import { type CampoDaCidade, montarEscolhaDaCidade } from "@/src/entrada/cidade-canonica-regras"
import type { Momento, Progresso } from "@/src/entrada/estrutura/fluxo"
import { mensagemDoProvisionamento } from "@/src/entrada/respostas"
import { CatalogoDeCidades, type Municipio } from "./CatalogoDeCidades"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"

const MOMENTOS = [
  ["chegando", "Estou chegando"],
  ["morando", "Moro aqui"],
  ["saindo", "Estou saindo"],
] as const

function municipioSalvo(ibgeCode: string | null, nome = ""): Municipio | null {
  return ibgeCode ? { id: "", nome, uf: "", ibgeCode } : null
}

export function CidadeENome({
  passo,
  conectado,
  progresso,
  salvar,
  finalizar,
  confirmado,
  voltarVinculo,
}: {
  passo: "cidade" | "nome" | "momento"
  conectado: boolean
  progresso: Progresso
  salvar: (mudancas: Partial<Progresso>) => Promise<void>
  finalizar: (mudancas: Partial<Progresso>) => Promise<void>
  confirmado: boolean
  voltarVinculo: (rever: boolean) => void
}) {
  const [rever, setRever] = useState<"cidade" | "nome" | null>(null)
  const tela = rever ?? passo
  const [cidade, setCidade] = useState(() =>
    municipioSalvo(progresso.cidadeIbge, progresso.cidade ?? ""),
  )
  const [nome, setNome] = useState(() =>
    [progresso.nome?.nome, progresso.nome?.sobrenome].filter(Boolean).join(" "),
  )
  const [momento, setMomento] = useState<Momento | "">(progresso.momento ?? "")
  const [chegada, setChegada] = useState(progresso.dataChegada ?? "")
  const [saida, setSaida] = useState(progresso.dataSaida ?? "")
  const [destino, setDestino] = useState(() => municipioSalvo(progresso.destinoIbge))
  const [campo, setCampo] = useState<CampoDaCidade | null>(null)
  const acao = useAcaoDaEntrada(conectado)
  const andamento = { atual: tela === "momento" ? 5 : 4, total: 5 }

  useEffect(() => {
    if (campo !== "dataChegada" && campo !== "dataSaida") return
    document.getElementById(campo === "dataChegada" ? "entrada-chegada" : "entrada-saida")?.focus()
  }, [campo])

  function reverPasso(p: "cidade" | "nome" | null) {
    acao.setErro("")
    setCampo(null)
    setRever(p)
  }

  const voltar = !acao.ocupado
    ? {
        voltar: () => {
          if (tela === "cidade") {
            if (rever === "cidade") reverPasso(null)
            else voltarVinculo(true)
          } else {
            reverPasso(tela === "momento" ? "nome" : "cidade")
          }
        },
      }
    : {}

  if (confirmado)
    return (
      <MolduraDaEntrada
        passo="confirmado"
        titulo="Vínculo confirmado"
        descricao="Agora você pode escolher a cidade que quer acompanhar."
        progresso={{ atual: 3, total: 5 }}
      >
        <Botao cheio tamanho="g" onClick={() => voltarVinculo(false)}>
          Escolher cidade
        </Botao>
      </MolduraDaEntrada>
    )

  if (tela === "cidade")
    return (
      <MolduraDaEntrada
        passo={tela}
        titulo="Qual é sua cidade?"
        descricao="Escolha o município que você quer acompanhar."
        progresso={andamento}
        {...voltar}
      >
        <CatalogoDeCidades
          id="entrada-cidade"
          rotulo="Cidade"
          escolhido={cidade}
          disabled={acao.ocupado}
          escolher={setCidade}
        />
        <ErroDoCampo>{acao.erro}</ErroDoCampo>
        <Botao
          cheio
          tamanho="g"
          carregando={acao.ocupado}
          disabled={acao.bloqueado || !cidade}
          onClick={() => {
            if (!cidade) return
            void acao.agir(async () => {
              await salvar({ cidade: cidade.nome, cidadeIbge: cidade.ibgeCode })
              setRever(passo === "momento" ? "nome" : null)
            })
          }}
        >
          Continuar
        </Botao>
      </MolduraDaEntrada>
    )

  if (tela === "nome")
    return (
      <MolduraDaEntrada
        passo={tela}
        titulo="Como podemos chamar você?"
        descricao="É assim que as outras famílias veem você."
        progresso={andamento}
        {...voltar}
      >
        <div className="flex min-w-0 items-center gap-4 rounded-folha bg-noite p-4 text-noite-foreground">
          <Avatar
            iniciais={nome
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((parte) => parte[0] ?? "")
              .join("")
              .toUpperCase()}
            tamanho="g"
          />
          <span className="min-w-0 wrap-anywhere font-semibold">
            {nome.trim() || "Seu nome"}
            {cidade?.nome && <span className="block text-corpo-p font-normal">{cidade.nome}</span>}
          </span>
        </div>
        <form
          className="grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault()
            if (nome.trim().length < 2) return
            void acao.agir(async () => {
              await salvar({ nome: { nome: nome.trim(), sobrenome: "" } })
              setRever(null)
            })
          }}
        >
          <Campo
            id="entrada-nome"
            rotulo="Nome ou apelido"
            ajuda="Prefira um apelido ou só o primeiro nome."
            erro={acao.erro}
          >
            <Entrada
              autoComplete="given-name"
              value={nome}
              maxLength={80}
              disabled={acao.ocupado}
              onChange={(evento) => {
                setNome(evento.target.value)
                acao.setErro("")
              }}
            />
          </Campo>
          <Botao
            type="submit"
            cheio
            tamanho="g"
            carregando={acao.ocupado}
            disabled={acao.bloqueado || nome.trim().length < 2}
          >
            Continuar
          </Botao>
        </form>
      </MolduraDaEntrada>
    )

  return (
    <MolduraDaEntrada
      passo={tela}
      titulo="Qual é seu momento na cidade?"
      descricao="Assim, o Bivaque acompanha a sua mudança."
      progresso={andamento}
      {...voltar}
    >
      <form
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          setCampo(null)
          const escolha = montarEscolhaDaCidade({
            uf: cidade ? cidade.uf || null : "",
            cidadeIbge: cidade?.ibgeCode ?? "",
            cidadeNome: cidade?.nome ?? "",
            momento,
            dataChegada: chegada,
            dataSaida: saida,
            destinoIbge: destino?.ibgeCode ?? "",
          })
          if (!escolha.ok) {
            setCampo(escolha.campo)
            acao.setErro(escolha.texto)
            return
          }
          void acao.agir(() => finalizar(escolha.mudancas), mensagemDoProvisionamento)
        }}
      >
        <Campo
          id="entrada-momento"
          rotulo="Momento"
          erro={campo === "momento" ? acao.erro : undefined}
        >
          <Selecao
            value={momento}
            disabled={acao.ocupado}
            onChange={(evento) => {
              const escolhido = MOMENTOS.find(([v]) => v === evento.target.value)
              setMomento(escolhido?.[0] ?? "")
              acao.setErro("")
            }}
          >
            <option value="">Escolha seu momento</option>
            {MOMENTOS.map(([valor, rotulo]) => (
              <option key={valor} value={valor}>
                {rotulo}
              </option>
            ))}
          </Selecao>
        </Campo>
        {momento === "chegando" && (
          <Campo
            id="entrada-chegada"
            rotulo="Data da chegada"
            erro={campo === "dataChegada" ? acao.erro : undefined}
          >
            <Entrada
              type="date"
              value={chegada}
              disabled={acao.ocupado}
              onChange={(evento) => {
                setChegada(evento.target.value)
                acao.setErro("")
              }}
            />
          </Campo>
        )}
        {momento === "saindo" && (
          <>
            <Campo
              id="entrada-saida"
              rotulo="Data da saída"
              erro={campo === "dataSaida" ? acao.erro : undefined}
            >
              <Entrada
                type="date"
                value={saida}
                disabled={acao.ocupado}
                onChange={(evento) => {
                  setSaida(evento.target.value)
                  acao.setErro("")
                }}
              />
            </Campo>
            <CatalogoDeCidades
              id="entrada-destino"
              rotulo="Cidade de destino"
              escolhido={destino}
              disabled={acao.ocupado}
              erro={campo === "destinoIbge" ? acao.erro : undefined}
              escolher={(cidade) => {
                setDestino(cidade)
                acao.setErro("")
              }}
            />
          </>
        )}
        {campo === null && <ErroDoCampo>{acao.erro}</ErroDoCampo>}
        <Botao type="submit" cheio tamanho="g" carregando={acao.ocupado} disabled={acao.bloqueado}>
          Concluir entrada
        </Botao>
      </form>
    </MolduraDaEntrada>
  )
}
