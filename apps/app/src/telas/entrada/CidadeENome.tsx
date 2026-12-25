import { useState } from "react"
import { Botao } from "@/src/ds"
import { montarEscolhaDaCidade } from "@/src/entrada/cidade-canonica-regras"
import type { Progresso } from "@/src/entrada/estrutura/fluxo"
import { mensagemDoProvisionamento } from "@/src/entrada/respostas"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { PassoCidade } from "./PassoCidade"
import { PassoMomento } from "./PassoMomento"
import { PassoNome } from "./PassoNome"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"

/** Com o vínculo confirmado, só aparece o que a pessoa ainda não respondeu antes da conta. */
export function CidadeENome({
  passo,
  conectado,
  progresso,
  salvar,
  finalizar,
  confirmado,
  voltarVinculo,
}: {
  passo: "cidade" | "momento" | "nome"
  conectado: boolean
  progresso: Progresso
  salvar: (mudancas: Partial<Progresso>) => Promise<void>
  finalizar: (mudancas: Partial<Progresso>) => Promise<void>
  confirmado: boolean
  voltarVinculo: (rever: boolean) => void
}) {
  const [rever, setRever] = useState<"cidade" | "momento" | null>(null)
  const [nome, setNome] = useState(() =>
    [progresso.nome?.nome, progresso.nome?.sobrenome].filter(Boolean).join(" "),
  )
  const acao = useAcaoDaEntrada(conectado)
  const tela = rever ?? passo
  const cidade = progresso.cidade ?? ""

  function reverPasso(proximo: typeof rever) {
    acao.setErro("")
    setRever(proximo)
  }

  if (confirmado)
    return (
      <MolduraDaEntrada
        passo="confirmado"
        titulo="Vínculo confirmado"
        descricao="Agora você pode escolher a cidade que quer acompanhar."
      >
        <Botao cheio tamanho="g" onClick={() => voltarVinculo(false)}>
          Escolher cidade
        </Botao>
      </MolduraDaEntrada>
    )

  if (tela === "cidade")
    return (
      <PassoCidade
        conectado={conectado}
        ocupado={acao.ocupado}
        erro={acao.erro}
        voltar={() => {
          acao.setErro("")
          voltarVinculo(true)
        }}
        escolher={(escolhida) =>
          void acao.agir(async () => {
            await salvar({ cidade: escolhida.nome, cidadeIbge: escolhida.ibgeCode })
            setRever(null)
          })
        }
      />
    )

  if (tela === "momento")
    return (
      <PassoMomento
        cidade={cidade}
        cidadeIbge={progresso.cidadeIbge ?? ""}
        inicial={{
          dataChegada: progresso.dataChegada ?? "",
          dataSaida: progresso.dataSaida ?? "",
        }}
        ocupado={acao.ocupado}
        bloqueado={acao.bloqueado}
        erro={acao.erro}
        voltar={() => reverPasso("cidade")}
        concluir={(mudancas) =>
          void acao.agir(async () => {
            // o nome da cidade pode faltar num rascunho antigo; o código é o que vale
            await salvar({ ...mudancas, cidade: progresso.cidade })
            setRever(null)
          })
        }
      />
    )

  return (
    <PassoNome
      nome={nome}
      mudar={(valor) => {
        setNome(valor)
        acao.setErro("")
      }}
      descricao="Seu vínculo está confirmado. Como podemos chamar você?"
      situacao="Vínculo confirmado"
      lugar={progresso.cidade}
      acao="Entrar no Bivaque"
      ocupado={acao.ocupado}
      bloqueado={acao.bloqueado}
      erro={acao.erro}
      voltar={() => reverPasso("momento")}
      enviar={() => {
        // um rascunho retomado dias depois pode ter uma data que já passou
        const escolha = montarEscolhaDaCidade({
          uf: null,
          cidadeIbge: progresso.cidadeIbge ?? "",
          cidadeNome: cidade || "Cidade escolhida",
          momento: progresso.momento ?? "",
          dataChegada: progresso.dataChegada ?? "",
          dataSaida: progresso.dataSaida ?? "",
          destinoIbge: progresso.destinoIbge ?? "",
        })
        if (!escolha.ok) {
          setRever("momento")
          acao.setErro(escolha.texto)
          return
        }
        void acao.agir(
          () => finalizar({ nome: { nome: nome.trim(), sobrenome: "" } }),
          mensagemDoProvisionamento,
        )
      }}
    />
  )
}
