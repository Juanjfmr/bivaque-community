import { useState } from "react"
import { Botao, CodigoOTP } from "@/src/ds"
import { mensagemDoConvite } from "@/src/entrada/mensagens"
import { mensagemDaFalha } from "@/src/entrada/respostas"
import { aceitarConvite, FalhaDaEntrada } from "@/src/entrada/servidor"
import { MolduraDaEntrada } from "./MolduraDaEntrada"
import { PassoNome } from "./PassoNome"
import { PedirChave } from "./PedirChave"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"

const TAMANHO_DA_CHAVE = 8
const CHAVE_VALIDA = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/

export function Familia({
  conectado,
  voltar,
  finalizar,
  nome,
  setNome,
  sair,
}: {
  conectado: boolean
  voltar: () => Promise<void>
  finalizar: () => void
  nome: string
  setNome: (valor: string) => void
  sair: () => void
}) {
  const [passo, ir] = useState<"chave" | "pedir" | "nome">("chave")
  const [chave, setChave] = useState("")
  const acao = useAcaoDaEntrada(conectado)

  function mudar(proximo: typeof passo) {
    acao.setErro("")
    ir(proximo)
  }

  if (passo === "pedir")
    return (
      <PedirChave conectado={conectado} tenho={() => mudar("chave")} voltar={() => mudar("chave")}>
        <Botao cheio variante="texto" onClick={sair}>
          Sair da conta
        </Botao>
      </PedirChave>
    )

  if (passo === "nome")
    return (
      <PassoNome
        nome={nome}
        mudar={(valor) => {
          setNome(valor)
          acao.setErro("")
        }}
        descricao="Como podemos chamar você?"
        acao="Confirmar convite"
        ocupado={acao.ocupado}
        bloqueado={acao.bloqueado}
        erro={acao.erro}
        voltar={() => mudar("chave")}
        enviar={() =>
          void acao.agir(
            async () => {
              await aceitarConvite({ codigo: chave, nome: nome.trim() })
              setChave("")
              finalizar()
            },
            (falha) => {
              if (
                falha instanceof FalhaDaEntrada &&
                (falha.codigo === "convite-invalido" || falha.status === 429)
              )
                ir("chave")
              return mensagemDaFalha(falha, mensagemDoConvite(falha))
            },
          )
        }
      />
    )

  return (
    <MolduraDaEntrada
      passo="chave"
      titulo="Digite sua Chave Familiar"
      descricao="São os oito caracteres que chegaram no e-mail do convite."
      voltar={acao.bloqueado ? undefined : () => void acao.agir(voltar)}
    >
      <form
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          if (CHAVE_VALIDA.test(chave)) mudar("nome")
          else acao.setErro("Confira os oito caracteres da chave.")
        }}
      >
        <CodigoOTP
          valor={chave}
          chave
          tamanho={TAMANHO_DA_CHAVE}
          autoFocus={false}
          disabled={acao.ocupado}
          erro={acao.erro}
          alterar={(valor) => {
            setChave(valor.toUpperCase())
            acao.setErro("")
          }}
        />
        <Botao
          type="submit"
          cheio
          tamanho="g"
          disabled={acao.ocupado || chave.length !== TAMANHO_DA_CHAVE}
        >
          Continuar
        </Botao>
      </form>
      <Botao cheio variante="texto" disabled={acao.ocupado} onClick={() => mudar("pedir")}>
        Não tenho a chave
      </Botao>
    </MolduraDaEntrada>
  )
}
