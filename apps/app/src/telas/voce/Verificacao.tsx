import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { Botao, Campo, CampoArquivo, Entrada, Esqueleto } from "@/src/ds"
import { mensagemDoCpf } from "@/src/entrada/respostas"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { CHAVE_DA_SESSAO } from "@/src/sessao/useSessao"
import { chaveDaFamilia, chaveDaVerificacao, useVerificacaoDaConta } from "@/src/voce/consulta"
import { tentarConfirmarCpf, tentarEnviarDocumento } from "@/src/voce/envio"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import { lerEstadoParaConfirmar } from "@/src/voce/falta-um-passo"
import {
  cpfValidoNaConta,
  erroDoArquivoDeDocumento,
  mascararCpfNaConta,
  situacaoDaVerificacao,
} from "@/src/voce/verificacao"
import { EmailFuncional } from "./EmailFuncional"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { TituloDaOpcao } from "./TituloDaOpcao"

/** A verificação da conta (`/voce?opcao=verificacao`): o próximo passo real de cada nível. */
export function Verificacao() {
  const escopo = escopoDaConta()
  const consulta = useVerificacaoDaConta()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const { comDocumento, continuarEm } = lerEstadoParaConfirmar(useLocation().state)
  const guardaCpf = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "verificacao", "cpf"))).current
  const guardaDocumento = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "verificacao", "documento")),
  ).current
  const montado = useRef(true)
  const [cpf, setCpf] = useState("")
  const [arquivo, setArquivo] = useState<File | undefined>(undefined)
  const [ocupado, setOcupado] = useState<"cpf" | "documento" | null>(null)
  const [erroCpf, setErroCpf] = useState("")
  const [erroDocumento, setErroDocumento] = useState("")
  const [mensagem, setMensagem] = useState("")
  const [codigoEnviado, setCodigoEnviado] = useState(false)
  const [documentoAberto, setDocumentoAberto] = useState(false)
  const tituloDoDocumento = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  /* o link some ao abrir o cartão: o foco vai para o título dele */
  useEffect(() => {
    if (documentoAberto) tituloDoDocumento.current?.focus()
  }, [documentoAberto])

  /* quem escolheu o documento em "Falta um passo" chega direto nele */
  const chegou = consulta.data !== undefined
  useEffect(() => {
    if (comDocumento && chegou) tituloDoDocumento.current?.focus()
  }, [comDocumento, chegou])

  const tela = telaDaLeitura(consulta)
  if (tela === "carregando") {
    return (
      <div
        className="mx-auto grid w-full max-w-2xl gap-3 px-4 pt-2"
        role="status"
        aria-label="Carregando"
      >
        <Esqueleto variante="titulo" />
        <Esqueleto variante="cartao" />
      </div>
    )
  }
  if (tela === "sem-permissao") {
    return (
      <SemPermissaoDaSecao
        titulo="Não foi possível abrir a verificação"
        erro={consulta.error}
        acao="verificacao"
      />
    )
  }
  if (tela === "sem-conexao") {
    return <SemConexaoDaSecao tentar={() => void consulta.refetch()} />
  }
  if (tela === "erro" || tela === "indisponivel" || consulta.data === undefined) {
    return (
      <FalhaDaSecao
        titulo="Não carregou a sua verificação"
        erro={consulta.error}
        acao="verificacao"
        tentar={() => void consulta.refetch()}
      />
    )
  }

  const nivel = consulta.data.nivel
  if (nivel === undefined) {
    return (
      <FalhaDaSecao
        titulo="Não carregou a sua verificação"
        erro={new Error("nível ausente")}
        acao="verificacao"
        tentar={() => void consulta.refetch()}
      />
    )
  }
  const situacao = situacaoDaVerificacao(nivel, consulta.data.documento)

  const recarregar = () => {
    void cliente.invalidateQueries({ queryKey: chaveDaVerificacao(escopo) })
    void cliente.invalidateQueries({ queryKey: CHAVE_DA_SESSAO })
  }

  const confirmarCpf = async () => {
    if (guardaCpf.ocupado() || ocupado !== null) return
    setErroCpf("")
    setMensagem("")
    if (!cpfValidoNaConta(cpf)) {
      setErroCpf("CPF inválido. Confira os dígitos.")
      return
    }
    setOcupado("cpf")
    const resultado = await tentarConfirmarCpf({
      guarda: guardaCpf,
      cpf,
      mensagem: (falha) => mensagemDaFalha(falha, "cpf"),
    })
    if (!montado.current) return
    setOcupado(null)
    setCpf("")
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      setErroCpf(resultado.mensagem)
      return
    }
    if (resultado.valor.status === "verified") {
      setMensagem("Vínculo confirmado.")
      recarregar()
      return
    }
    setErroCpf(mensagemDoCpf(resultado.valor))
    void cliente.invalidateQueries({ queryKey: chaveDaVerificacao(escopo) })
  }

  const enviarDocumento = async () => {
    if (guardaDocumento.ocupado() || ocupado !== null) return
    setErroDocumento("")
    setMensagem("")
    const problema = erroDoArquivoDeDocumento(arquivo)
    if (problema !== null || arquivo === undefined) {
      setErroDocumento(problema ?? "Escolha um arquivo para enviar.")
      return
    }
    setOcupado("documento")
    const enviado = await tentarEnviarDocumento({
      guarda: guardaDocumento,
      arquivo,
      mensagem: (falha) => mensagemDaFalha(falha, "documento"),
    })
    if (!montado.current) return
    setOcupado(null)
    if (enviado.tipo === "ignorado") return
    if (enviado.tipo === "falha") {
      setErroDocumento(enviado.mensagem)
      return
    }
    setArquivo(undefined)
    setMensagem("Documento enviado. A equipe analisa e você recebe um aviso.")
    recarregar()
  }

  const podeCpf = situacao.acao === "cpf"
  const podeDocumento = situacao.acao === "cpf" || situacao.acao === "documento"
  /* uma ação por vez: esperando o código, o documento vira só um link; envio em curso ou com erro fica */
  const documentoRecolhido =
    codigoEnviado && !documentoAberto && ocupado !== "documento" && erroDocumento === ""

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-4 px-4 pt-2 pb-4">
      <TituloDaOpcao>Verificação</TituloDaOpcao>
      <section aria-labelledby="titulo-situacao" className="grid gap-2 rounded-folha bg-card p-4">
        <h2 id="titulo-situacao" className="disp text-titulo-3 wrap-break-word">
          {situacao.titulo}
        </h2>
        <p className="text-corpo text-muted-foreground wrap-break-word">{situacao.texto}</p>
        {situacao.proximoPasso !== null && (
          <p className="text-corpo wrap-break-word">{situacao.proximoPasso}</p>
        )}
      </section>

      {mensagem !== "" && (
        <p role="status" className="text-corpo font-semibold text-ok wrap-break-word">
          {mensagem}
        </p>
      )}

      {nivel === 2 && continuarEm !== null && (
        <Botao cheio onClick={() => void navegar({ href: continuarEm, replace: true })}>
          Continuar de onde parei
        </Botao>
      )}

      {podeCpf && (
        <form
          noValidate
          className="grid gap-4 rounded-folha bg-card p-4"
          onSubmit={(evento) => {
            evento.preventDefault()
            void confirmarCpf()
          }}
        >
          <h2 className="disp text-titulo-3">Confirmar pelo CPF</h2>
          <p className="text-corpo-p text-muted-foreground">
            Conferimos no Portal da Transparência se você é militar. O CPF vai só na consulta e não
            fica guardado.
          </p>
          <Campo id="verificacao-cpf" rotulo="CPF" erro={erroCpf} className="gap-2">
            <Entrada
              id="verificacao-cpf"
              name="cpf"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="send"
              placeholder="000.000.000-00"
              value={cpf}
              disabled={ocupado !== null}
              onChange={(evento) => {
                setCpf(mascararCpfNaConta(evento.target.value))
                setErroCpf("")
              }}
            />
          </Campo>
          <Botao
            type="submit"
            cheio
            carregando={ocupado === "cpf"}
            textoCarregando="Conferindo"
            disabled={ocupado !== null || cpf === ""}
          >
            Confirmar CPF
          </Botao>
        </form>
      )}

      {nivel === 1 && (
        <EmailFuncional
          key={escopo}
          escopo={escopo}
          aoConfirmar={(texto) => {
            setMensagem(texto)
            setErroDocumento("")
            recarregar()
            void cliente.invalidateQueries({ queryKey: chaveDaFamilia(escopo) })
          }}
          aoRecusarCodigo={() =>
            void cliente.invalidateQueries({ queryKey: chaveDaVerificacao(escopo) })
          }
          aoMudarDePasso={(noCodigo) => {
            setCodigoEnviado(noCodigo)
            setDocumentoAberto(false)
          }}
        />
      )}

      {podeDocumento && documentoRecolhido && (
        <Botao
          variante="texto"
          className="justify-self-center"
          onClick={() => setDocumentoAberto(true)}
        >
          Prefiro enviar um documento
        </Botao>
      )}

      {podeDocumento && !documentoRecolhido && (
        <form
          noValidate
          className="grid gap-4 rounded-folha bg-card p-4"
          onSubmit={(evento) => {
            evento.preventDefault()
            void enviarDocumento()
          }}
        >
          <h2 ref={tituloDoDocumento} tabIndex={-1} className="disp text-titulo-3 outline-hidden">
            {nivel === 1 && consulta.data.documento === "needs_replacement"
              ? "Enviar outro documento"
              : "Enviar documento"}
          </h2>
          <p className="text-corpo-p text-muted-foreground">
            Escolha um documento que comprove seu vínculo militar. A equipe confere antes de liberar
            todas as ações.
          </p>
          <Campo
            id="verificacao-documento"
            rotulo="Documento"
            ajuda="PDF, JPEG ou PNG de até 10 MB."
            erro={erroDocumento}
            className="gap-2"
          >
            <CampoArquivo
              accept="application/pdf,image/jpeg,image/png"
              disabled={ocupado !== null}
              arquivo={arquivo}
              onChange={(evento) => {
                setArquivo(evento.target.files?.[0])
                setErroDocumento("")
              }}
            />
          </Campo>
          <Botao
            type="submit"
            cheio
            carregando={ocupado === "documento"}
            textoCarregando="Enviando"
            disabled={ocupado !== null || arquivo === undefined}
          >
            Enviar documento
          </Botao>
        </form>
      )}
    </div>
  )
}
