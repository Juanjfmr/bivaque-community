import { useState } from "react"
import { Botao, Campo, CampoArquivo, Entrada, ErroDoCampo } from "@/src/ds"
import { mascararCpf, type Verificacao } from "@/src/entrada/estrutura/fluxo"
import { confirmarCpf } from "@/src/entrada/jornada"
import { mensagemDaFalha, mensagemDoCpf } from "@/src/entrada/respostas"
import { enviarDocumento, FalhaDaEntrada } from "@/src/entrada/servidor"
import { Garantia, MolduraDaEntrada } from "./MolduraDaEntrada"
import { useAcaoDaEntrada } from "./useAcaoDaEntrada"

export function VinculoMilitar({
  passo,
  conectado,
  ir,
  atualizar,
  sair,
  verificacao,
  comEmail,
  pedirEmail,
}: {
  passo: "cpf" | "documento" | "analise"
  conectado: boolean
  ir: (passo: "vinculo" | "cpf" | "documento") => void
  atualizar: () => Promise<unknown>
  sair: () => void
  verificacao: Verificacao
  /** a pessoa pediu o e-mail militar, que vem depois do CPF */
  comEmail: boolean
  pedirEmail: () => void
}) {
  const [cpf, setCpf] = useState("")
  const [arquivo, setArquivo] = useState<File>()
  const [oferecerDocumento, setOferecerDocumento] = useState(
    verificacao === "nao-encontrada" ||
      verificacao === "portal-fora" ||
      verificacao === "consultando",
  )
  const acao = useAcaoDaEntrada(conectado)

  function voltar(destino: "vinculo" | "cpf") {
    setCpf("")
    setArquivo(undefined)
    acao.setErro("")
    ir(destino)
  }

  if (passo === "analise") {
    const semSituacao = verificacao === "documento-indisponivel"
    return (
      <MolduraDaEntrada
        passo={passo}
        ajuda
        titulo={semSituacao ? "Situação do vínculo" : "Documento em análise"}
        descricao={
          semSituacao
            ? "Não foi possível conferir a situação do seu vínculo agora."
            : "Recebemos seu documento. Você pode sair e voltar depois para acompanhar a análise."
        }
      >
        <ErroDoCampo>{acao.erro}</ErroDoCampo>
        <Botao
          cheio
          carregando={acao.ocupado}
          disabled={acao.bloqueado}
          onClick={() =>
            void acao.agir(async () => {
              await atualizar()
            })
          }
        >
          {semSituacao ? "Tentar de novo" : "Verificar situação"}
        </Botao>
        <Botao cheio variante="texto" disabled={acao.ocupado} onClick={sair}>
          Sair da conta
        </Botao>
      </MolduraDaEntrada>
    )
  }

  if (passo === "documento")
    return (
      <MolduraDaEntrada
        passo={passo}
        ajuda
        titulo="Envie seu documento"
        descricao="Escolha um documento que comprove seu vínculo militar."
        {...(!acao.ocupado ? { voltar: () => voltar("cpf") } : {})}
      >
        <form
          className="grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault()
            if (!arquivo || acao.bloqueado) return
            const campo = evento.currentTarget
            void acao.agir(
              async () => {
                try {
                  await enviarDocumento(arquivo)
                } finally {
                  campo.reset()
                  setArquivo(undefined)
                }
                await atualizar()
              },
              (falha) =>
                mensagemDaFalha(
                  falha,
                  falha instanceof FalhaDaEntrada && falha.status === 413
                    ? "Escolha um arquivo de até 10 MB."
                    : "Não foi possível enviar o documento. Confira o arquivo e tente de novo.",
                ),
            )
          }}
        >
          <Campo
            id="entrada-documento"
            rotulo="Documento"
            ajuda="PDF, JPEG ou PNG de até 10 MB."
            erro={acao.erro}
          >
            <CampoArquivo
              accept="application/pdf,image/jpeg,image/png"
              disabled={acao.ocupado}
              arquivo={arquivo}
              onChange={(evento) => {
                setArquivo(evento.target.files?.[0])
                acao.setErro("")
              }}
            />
          </Campo>
          <Botao
            type="submit"
            cheio
            tamanho="g"
            carregando={acao.ocupado}
            disabled={acao.bloqueado || !arquivo}
          >
            Enviar documento
          </Botao>
        </form>
      </MolduraDaEntrada>
    )

  return (
    <MolduraDaEntrada
      passo={passo}
      ajuda
      titulo="Qual é seu CPF?"
      descricao="Conferimos no Portal da Transparência se você é militar."
      {...(!acao.ocupado ? { voltar: () => voltar("vinculo") } : {})}
    >
      <form
        autoComplete="off"
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          void acao.agir(
            async () => {
              const resultado = await confirmarCpf(cpf).finally(() => setCpf(""))
              if (resultado.status === "verified") {
                await atualizar()
              } else {
                setOferecerDocumento(true)
                acao.setErro(mensagemDoCpf(resultado))
              }
            },
            (falha) => {
              if (falha instanceof FalhaDaEntrada && falha.codigo === "cpf-invalido")
                return "CPF inválido. Confira os dígitos."
              if (falha instanceof FalhaDaEntrada && falha.status >= 500) setOferecerDocumento(true)
              return mensagemDaFalha(falha, "Não foi possível conferir o CPF agora. Tente de novo.")
            },
          )
        }}
      >
        <Campo id="entrada-cpf" rotulo="CPF" erro={acao.erro}>
          <Entrada
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="send"
            placeholder="000.000.000-00"
            className="num"
            value={cpf}
            disabled={acao.ocupado}
            onChange={(evento) => {
              setCpf(mascararCpf(evento.target.value))
              acao.setErro("")
            }}
          />
        </Campo>
        {oferecerDocumento && (
          <Botao
            type="button"
            cheio
            variante="tonal"
            disabled={acao.ocupado}
            onClick={() => {
              setCpf("")
              acao.setErro("")
              ir("documento")
            }}
          >
            Enviar documento
          </Botao>
        )}
        <Botao
          type="submit"
          cheio
          tamanho="g"
          carregando={acao.ocupado}
          disabled={acao.bloqueado || !cpf}
        >
          Confirmar CPF
        </Botao>
        {comEmail ? (
          <p role="status" className="text-center text-corpo-p text-balance text-muted-foreground">
            O CPF vem primeiro. Depois dele, pedimos seu e-mail militar.
          </p>
        ) : (
          <Botao type="button" cheio variante="texto" disabled={acao.ocupado} onClick={pedirEmail}>
            Usar o e-mail militar
          </Botao>
        )}
        <Garantia>Não guardamos seu CPF.</Garantia>
      </form>
    </MolduraDaEntrada>
  )
}
