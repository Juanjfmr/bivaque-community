import { Browser } from "@capacitor/browser"
import { Capacitor } from "@capacitor/core"
import { useEffect, useRef, useState } from "react"
import { IconeGoogle } from "@/components/bivaque/icone-google"
import { criarAcaoOtimista } from "@/lib/acao-otimista"
import type { PropsDaEtapa } from "@/src/entrada/estrutura/etapas-conta"
import {
  cpfValido,
  mascararCpf,
  mascararEmail,
  type Verificacao,
  type Via,
} from "@/src/entrada/estrutura/fluxo"
import { Moldura } from "@/src/entrada/estrutura/moldura"
import { Icone } from "@/src/pecas/icone"
import { Botao, Campo, CampoDeArquivo, CampoDeCodigo, Nota } from "@/src/pecas/pecas"
import { useServidorDaEntrada } from "./contexto"
import {
  deveEnviarCodigo,
  registrarEnvioDeCodigo,
  registrarResultadoDoCodigo,
  type SituacaoDoCodigo,
} from "./guardas-da-entrada"
import { FalhaDaEntrada, type GrupoDaEntrada, type PreviewDoConvite } from "./servidor"

const base = import.meta.env.BASE_URL

/** A linha dos três documentos, antes dos caminhos e no retorno do provedor. */
/** Os documentos do aceite, em linhas tocáveis (V5.5), com o caminho real. */
const DOCUMENTOS = [
  { caminho: "privacidade", rotulo: "Política de Privacidade" },
  { caminho: "termos-de-uso", rotulo: "Termo de Uso" },
  { caminho: "conduta", rotulo: "Código de Conduta" },
] as const

export function LinhaDoAceite({
  aceito,
  aoMudar,
}: {
  aceito: boolean
  aoMudar: (valor: boolean) => void
}) {
  return (
    <div className="f01-aceite">
      <label htmlFor="f01-aceite-termos" className="f01-linha-opcao">
        <span className="f01-caixa">
          <input
            id="f01-aceite-termos"
            type="checkbox"
            checked={aceito}
            onChange={(evento) => aoMudar(evento.target.checked)}
          />
          <Icone nome="check" className="f01-caixa-marca" />
        </span>
        <span>
          Aceito a Política de Privacidade, o Termo de Uso e o Código de Conduta de 25/11/2026.
        </span>
      </label>
      <ul className="f01-documentos" aria-label="Documentos">
        {DOCUMENTOS.map((documento) => (
          <li key={documento.caminho}>
            <a href={`${base}${documento.caminho}`} target="_blank" rel="noopener noreferrer">
              <span>{documento.rotulo}</span>
              <Icone nome="open_in_new" className="size-4" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** O mesmo vocabulário do convite em etapas-conta.tsx: 8 letras/números. */
function normalizarCodigo(valor: string): string {
  return valor
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
}

// ── 1. Conta ─────────────────────────────────────────────────────────────────
type ModoDaConta = "escolha" | "email" | "codigo"

export function Conta({ progresso, concluir, erro, avisoDoProvedor }: PropsDaEtapa) {
  const servidor = useServidorDaEntrada()
  const [modo, setModo] = useState<ModoDaConta>("escolha")
  const [aceito, setAceito] = useState(!progresso.aceitePendente)
  const [email, setEmail] = useState("")
  const [codigo, setCodigo] = useState("")
  const [problema, setProblema] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [convite, setConvite] = useState(
    progresso.convite || (servidor?.codigoDoConvite.current ?? "") !== "",
  )
  const [codigoDoConvite, setCodigoDoConvite] = useState(() =>
    normalizarCodigo(servidor?.codigoDoConvite.current ?? ""),
  )
  const [preview, setPreview] = useState<PreviewDoConvite | null>(null)
  const [confirmandoConvite, setConfirmandoConvite] = useState(false)
  const [nome, setNome] = useState("")
  const [sobrenome, setSobrenome] = useState("")
  const [falhaDoProvedor, setFalhaDoProvedor] = useState<string | null>(avisoDoProvedor ?? null)
  const situacaoCodigo = useRef<SituacaoDoCodigo>("idle")
  const ultimoCodigo = useRef<string | null>(null)

  // O código da URL foi para a memória da tela; se a montagem da Conta correu
  // antes desse efeito, apanha o valor de novo sem voltar a pô-lo na barra.
  useEffect(() => {
    const emMemoria = normalizarCodigo(servidor?.codigoDoConvite.current ?? "")
    if (emMemoria !== "" && codigoDoConvite === "") setCodigoDoConvite(emMemoria)
  }, [servidor, codigoDoConvite])

  // Só a sessão autenticada pode cair na tela isolada do aceite. O `via: email`
  // pré-selecionado pelo link de convite não é autenticação e continua vendo a
  // porta, o e-mail, o código e a prévia do convite.
  const soAceite = progresso.autenticado && progresso.aceitePendente && servidor !== null

  const entrarCom = async (via: Exclude<Via, "email">) => {
    if (servidor === null) {
      concluir({ via, nome: { nome: "Ana", sobrenome: "Souza" }, aceitePendente: false })
      return
    }
    setOcupado(true)
    try {
      const url = await servidor.iniciarGoogle(via)
      if (Capacitor.isNativePlatform()) await Browser.open({ url })
      else window.location.assign(url)
    } catch {
      setFalhaDoProvedor("Não foi possível abrir o provedor agora. Tente de novo.")
    } finally {
      setOcupado(false)
    }
  }

  const usarConvite = async () => {
    const limpo = normalizarCodigo(codigoDoConvite)
    if (!/^[A-Z0-9]{8}$/.test(limpo)) {
      setProblema("São 8 letras e números, como BVQ7K2MA.")
      erro("codigo-invalido")
      return
    }
    setOcupado(true)
    if (servidor !== null) {
      // A prévia vem antes de qualquer envio: um convite inválido não pode criar
      // conta no provedor. Falha devolve o controle ao campo, sem gravar token.
      const resultado = await servidor.previewConvite(limpo)
      if (resultado.estado !== "ok") {
        setOcupado(false)
        setProblema(
          resultado.estado === "limite"
            ? "Muitas tentativas seguidas. Espere alguns minutos."
            : resultado.estado === "indisponivel"
              ? "O convite está indisponível agora. Tente de novo."
              : "Este convite não existe, venceu ou já foi usado.",
        )
        return
      }
      servidor.convitePreview.current = resultado
      setPreview(resultado)
      if (resultado.email !== null) setEmail(resultado.email)
    }
    servidor?.registrarConvite(limpo)
    setOcupado(false)
    setProblema(null)
    setModo("email")
  }

  const enviar = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setProblema("Falta algo no e-mail, como o @ ou o domínio.")
      erro("email-invalido")
      return
    }
    if (servidor === null) {
      setModo("codigo")
      return
    }
    setOcupado(true)
    if (convite) {
      // Confere o e-mail pela API existente antes de emitir o código.
      const conferencia = await servidor.previewConvite(
        normalizarCodigo(servidor.codigoDoConvite.current ?? codigoDoConvite),
        email.trim(),
      )
      if (conferencia.estado !== "ok") {
        setOcupado(false)
        setProblema(
          conferencia.estado === "email-nao-confere"
            ? "Este convite não vale para este e-mail. Confira com quem convidou."
            : conferencia.estado === "limite"
              ? "Muitas tentativas seguidas. Espere alguns minutos."
              : conferencia.estado === "indisponivel"
                ? "O convite está indisponível agora. Tente de novo."
                : "Este convite não existe, venceu ou já foi usado.",
        )
        return
      }
      servidor.convitePreview.current = conferencia
    }
    const resultado = await servidor.enviarCodigo(email.trim())
    setOcupado(false)
    if (resultado.estado === "enviado") {
      servidor.emailEmTransito.current = email.trim()
      setProblema(null)
      setModo("codigo")
      return
    }
    setProblema(
      resultado.estado === "limite"
        ? `Aguarde ${resultado.reenviarEm} s para pedir outro código.`
        : "Não foi possível enviar o código agora. Verifique a conexão e tente de novo.",
    )
  }

  const conferir = async (digitos: string) => {
    // Enter + clique (ou cola + clique) com os mesmos seis dígitos é um envio
    // só: a guarda usa a situação síncrona, não o estado do React.
    if (!deveEnviarCodigo(situacaoCodigo.current, digitos, ultimoCodigo.current)) return
    situacaoCodigo.current = registrarEnvioDeCodigo(situacaoCodigo.current)
    ultimoCodigo.current = digitos
    setOcupado(true)
    const avancar = () => {
      // O OTP só autentica. Aceitar o convite exige nome e confirmação explícita
      // na tela própria; daqui não sai nenhum aceite implícito.
      if (convite) {
        setConfirmandoConvite(true)
        return
      }
      concluir({
        via: "email",
        emailMascarado: mascararEmail(email),
        aceitePendente: false,
        convite: false,
      })
    }
    if (servidor === null) {
      setOcupado(false)
      if (digitos === "000000") {
        situacaoCodigo.current = registrarResultadoDoCodigo(false)
        ultimoCodigo.current = null
        setProblema("Código errado ou vencido. Confira ou peça outro.")
        setCodigo("")
        erro("codigo-invalido")
        return
      }
      situacaoCodigo.current = registrarResultadoDoCodigo(true)
      avancar()
      return
    }
    const resultado = await servidor.verificarCodigo(digitos)
    setOcupado(false)
    if (resultado.estado === "autenticado") {
      situacaoCodigo.current = registrarResultadoDoCodigo(true)
      avancar()
      return
    }
    situacaoCodigo.current = registrarResultadoDoCodigo(false)
    ultimoCodigo.current = null
    if (resultado.estado === "membro" || resultado.estado === "verificacao-indisponivel") return
    setProblema(
      resultado.estado === "codigo-invalido"
        ? "Código errado ou vencido. Confira ou peça outro."
        : resultado.estado === "limite"
          ? `Muitas tentativas. Aguarde ${resultado.reenviarEm} s e peça outro código.`
          : "Não foi possível conferir o código agora. Tente de novo.",
    )
    setCodigo("")
    erro("codigo-invalido")
  }

  if (confirmandoConvite) {
    return (
      <Moldura
        titulo="Confirme seu nome"
        apoio="É assim que a família vai ver você. Seu nome é gravado só quando você confirmar."
        aoEnviar={() => {
          if (nome.trim().length < 2) {
            setProblema("Escreva seu nome.")
            return
          }
          concluir({
            via: "email",
            emailMascarado: mascararEmail(email),
            aceitePendente: false,
            convite: true,
            nome: { nome: nome.trim(), sobrenome: sobrenome.trim() },
          })
        }}
        acao={{ rotulo: "Aceitar convite e continuar" }}
      >
        <div className="f01-dupla">
          <Campo
            rotulo="Nome"
            autoComplete="given-name"
            value={nome}
            erro={problema}
            onChange={(evento) => {
              setNome(evento.target.value)
              setProblema(null)
            }}
          />
          <Campo
            rotulo="Sobrenome"
            autoComplete="family-name"
            value={sobrenome}
            onChange={(evento) => setSobrenome(evento.target.value)}
          />
        </div>
      </Moldura>
    )
  }

  if (soAceite) {
    return (
      <Moldura
        titulo="Antes de começar"
        aoEnviar={() => {
          if (!aceito) {
            setProblema("Aceite os três documentos para continuar.")
            return
          }
          concluir({ aceitePendente: false })
        }}
        acao={{ rotulo: ocupado ? "Gravando…" : "Aceito e continuo", carregando: ocupado }}
      >
        <LinhaDoAceite aceito={aceito} aoMudar={setAceito} />
        {problema === null ? null : <Nota icone="error">{problema}</Nota>}
      </Moldura>
    )
  }

  if (modo === "email") {
    return (
      <Moldura
        titulo={
          preview?.estado === "ok" ? `Convite de ${preview.inviterName}` : "Qual é o seu e-mail?"
        }
        apoio={
          convite
            ? "Confira o e-mail do convite. Você pode corrigir antes de receber o código."
            : null
        }
        aoEnviar={() => {
          void enviar()
        }}
        acao={{ rotulo: ocupado ? "Enviando…" : "Enviar código", carregando: ocupado }}
        secundaria={{ rotulo: "Voltar", aoTocar: () => setModo("escolha") }}
      >
        <Campo
          rotulo="E-mail"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          erro={problema}
          ajuda="Vamos mandar um código de 6 números para você entrar."
          onChange={(evento) => {
            setEmail(evento.target.value)
            setProblema(null)
          }}
        />
      </Moldura>
    )
  }

  if (modo === "codigo") {
    return (
      <Moldura
        titulo="Digite o código"
        aoEnviar={() => void conferir(codigo)}
        acao={{ rotulo: "Continuar" }}
      >
        <CampoDeCodigo
          rotulo="Código de 6 números"
          valor={codigo}
          erro={problema}
          aoMudar={(digitos) => {
            setCodigo(digitos)
            setProblema(null)
            if (digitos.length === 6) void conferir(digitos)
          }}
        />
      </Moldura>
    )
  }

  return (
    <Moldura
      titulo="A comunidade militar da sua cidade."
      apoio="Todo membro é verificado."
      // A Moldura tem o único formulário da etapa. Com o convite aberto, o
      // botão principal e o Enter no campo submetem todos para usarConvite.
      {...(convite
        ? {
            aoEnviar: () => {
              void usarConvite()
            },
            acao: { rotulo: "Usar", carregando: ocupado },
          }
        : {})}
    >
      <LinhaDoAceite aceito={aceito} aoMudar={setAceito} />
      {falhaDoProvedor === null ? null : (
        <Nota icone="error" role="alert">
          {falhaDoProvedor}
        </Nota>
      )}
      <div className="f01-porta-botoes">
        <Botao
          cheio
          disabled={!aceito || ocupado}
          onClick={() => {
            void entrarCom("google")
          }}
        >
          <IconeGoogle />
          Continuar com Google
        </Botao>
        <Botao
          cheio
          tom="contorno"
          disabled={!aceito || ocupado}
          onClick={() => {
            void entrarCom("apple")
          }}
        >
          Continuar com Apple
        </Botao>
        <Botao
          cheio
          tom="contorno"
          disabled={!aceito || ocupado}
          onClick={() => {
            if (!aceito) {
              setProblema("Aceite os três documentos para continuar.")
              return
            }
            setProblema(null)
            setModo("email")
          }}
        >
          Continuar com e-mail
        </Botao>
      </div>
      {problema === null ? null : <Nota icone="error">{problema}</Nota>}
      {convite ? (
        <Campo
          rotulo="Código do convite"
          value={codigoDoConvite}
          autoComplete="off"
          autoCapitalize="characters"
          onChange={(evento) => setCodigoDoConvite(evento.target.value)}
        />
      ) : (
        <button
          type="button"
          className="pc-link f01-convite-abrir min-h-11 inline-flex items-center"
          onClick={() => setConvite(true)}
        >
          Tenho um código de convite
        </button>
      )}
    </Moldura>
  )
}

// ── 2. Vínculo: CPF, verificação animada e nome na mesma tela ────────────────
const TIPOS_DE_DOCUMENTO = new Set(["application/pdf", "image/jpeg", "image/png"])
const LIMITE_DO_DOCUMENTO = 10 * 1024 * 1024

export function Vinculo({ progresso, concluir, atualizar, erro }: PropsDaEtapa) {
  const servidor = useServidorDaEntrada()
  // O resultado da consulta e o do documento são fatos observados: entram no
  // progresso sem mudar de etapa. Só a ação explícita da pessoa avança.
  const registrar = atualizar ?? (() => {})
  const [cpf, setCpf] = useState("")
  const [problema, setProblema] = useState<string | null>(null)
  const [conferindo, setConferindo] = useState(false)
  const [nome, setNome] = useState(progresso.nome?.nome ?? "")
  const [sobrenome, setSobrenome] = useState(progresso.nome?.sobrenome ?? "")
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [enviandoDocumento, setEnviandoDocumento] = useState(false)
  const v: Verificacao = progresso.verificacao
  const confirmada = v === "confirmada"
  const emAnalise = v === "documento-em-analise"
  const precisaDocumento = v === "nao-encontrada" || v === "portal-fora"
  const concluida = confirmada || emAnalise

  const consultar = async () => {
    if (!cpfValido(cpf)) {
      setProblema("Esse CPF não existe. Confira os números.")
      erro("cpf-invalido")
      return
    }
    setProblema(null)
    setConferindo(true)
    if (servidor === null) {
      registrar({ verificacao: "confirmada" })
      return
    }
    try {
      const resultado = await servidor.consultarCpf(cpf.replace(/\D/g, ""))
      const mapa: Record<string, Verificacao> = {
        verified: "confirmada",
        pending: "consultando",
        rejected: "nao-encontrada",
        temporary_error: "portal-fora",
      }
      registrar({ verificacao: mapa[resultado.status] ?? "portal-fora" })
    } catch {
      setProblema("Não foi possível confirmar agora. Tente de novo ou envie um documento.")
    } finally {
      setConferindo(false)
    }
  }

  const enviarDocumento = async () => {
    if (arquivo === null) {
      setProblema("Escolha o arquivo antes de enviar.")
      return
    }
    if (servidor === null) {
      registrar({ verificacao: "documento-em-analise" })
      return
    }
    setEnviandoDocumento(true)
    try {
      await servidor.enviarDocumento(arquivo)
      registrar({ verificacao: "documento-em-analise" })
    } catch (falha) {
      setProblema(
        falha instanceof FalhaDaEntrada && falha.codigo === "documento-recusado"
          ? "O arquivo não foi aceito. Confira o formato e o tamanho."
          : "Não foi possível enviar o arquivo agora. Tente de novo.",
      )
    } finally {
      setEnviandoDocumento(false)
    }
  }

  const avancar = () => {
    if (nome.trim().length < 2) {
      setProblema("Escreva seu nome.")
      return
    }
    // Análise/documento não provêem cadastro: o próximo passo real é a Início,
    // onde a pessoa acompanha a análise sem ficar presa ao carrossel.
    concluir({
      nome: { nome: nome.trim(), sobrenome: sobrenome.trim() },
      verificacao: v,
      ...(emAnalise ? { etapa: "inicio" as const } : {}),
    })
  }

  return (
    <Moldura
      titulo="Qual é o seu CPF?"
      apoio="Ele confirma que você é militar, veterano ou pensionista."
      aoEnviar={() => {
        if (precisaDocumento) void enviarDocumento()
        else if (!concluida) void consultar()
        else avancar()
      }}
      acao={{
        rotulo: conferindo
          ? "Confirmando…"
          : precisaDocumento
            ? "Enviar documento"
            : emAnalise
              ? "Ir para a Início"
              : confirmada
                ? "Confirmar nome e continuar"
                : "Continuar",
        carregando: conferindo || enviandoDocumento,
      }}
    >
      {!concluida ? (
        <>
          <Campo
            rotulo="CPF"
            inputMode="numeric"
            autoComplete="off"
            value={cpf}
            erro={problema}
            onChange={(evento) => {
              setCpf(mascararCpf(evento.target.value))
              setProblema(null)
            }}
          />
          <ol
            className="f01-linha-do-tempo f01-verificacao"
            data-etapa={v}
            aria-label="Verificação do vínculo"
          >
            <li data-estado={cpf.length > 0 ? "feito" : "atual"}>CPF recebido</li>
            <li data-estado={conferindo || v === "consultando" ? "atual" : "futuro"}>
              Conferindo no Portal da Transparência
            </li>
            <li data-estado={confirmada ? "feito" : "futuro"}>Vínculo confirmado</li>
          </ol>
        </>
      ) : null}

      {precisaDocumento ? (
        <>
          <Nota icone="error">
            {v === "portal-fora"
              ? "O Portal está fora do ar. Envie um documento ou espere: tentamos de novo."
              : "Não achamos seu vínculo no Portal. Envie um documento para a equipe conferir."}
          </Nota>
          <CampoDeArquivo
            rotulo="Escolher arquivo"
            dica="PDF, JPG ou PNG, até 10 MB"
            escolhido={arquivo ? `${arquivo.type === "application/pdf" ? "PDF" : "Imagem"}` : null}
            aceitar="application/pdf,image/jpeg,image/png"
            erro={problema}
            aoEscolher={(escolhido) => {
              if (escolhido === undefined) return
              if (!TIPOS_DE_DOCUMENTO.has(escolhido.type) || escolhido.size > LIMITE_DO_DOCUMENTO) {
                setProblema("Use um PDF, JPG ou PNG de até 10 MB.")
                erro("documento-invalido")
                return
              }
              setArquivo(escolhido)
              setProblema(null)
            }}
          />
        </>
      ) : null}

      {confirmada ? (
        <div className="f01-confirmacao" role="status">
          <p className="pc-apoio">
            <Icone nome="check_circle" preenchido /> Vínculo confirmado. Confirme seu nome para
            continuar.
          </p>
        </div>
      ) : null}

      {emAnalise ? (
        <div className="f01-confirmacao" role="status">
          <Nota icone="hourglass_top">Documento em análise</Nota>
          <ol className="f01-linha-do-tempo">
            <li data-estado="feito">Documento enviado</li>
            <li data-estado="atual">Em análise, até 2 dias úteis</li>
            <li data-estado="futuro">Você entra na comunidade</li>
          </ol>
          <p className="pc-apoio">
            O cadastro permanece como está: nenhum membro é provisionado antes da análise.
          </p>
        </div>
      ) : null}

      <div className="f01-dupla">
        <Campo
          rotulo="Nome"
          autoComplete="given-name"
          value={nome}
          erro={problema}
          onChange={(evento) => {
            setNome(evento.target.value)
            setProblema(null)
          }}
        />
        <Campo
          rotulo="Sobrenome"
          autoComplete="family-name"
          value={sobrenome}
          onChange={(evento) => setSobrenome(evento.target.value)}
        />
      </div>
    </Moldura>
  )
}

// ── 3. Cidade (com sugestão permitida e momento) ─────────────────────────────
export { CidadeEMomento as Cidade } from "@/src/entrada/estrutura/etapas-conta"

// ── 4. Grupos opcional, carrossel com Entrar otimista ────────────────────────
export function Grupos({ progresso, concluir, previa }: PropsDaEtapa) {
  const servidor = useServidorDaEntrada()
  const [grupos, setGrupos] = useState<readonly string[]>(progresso.grupos)
  const [reais, setReais] = useState<readonly GrupoDaEntrada[] | null>(null)
  const [falha, setFalha] = useState<string | null>(null)
  const [semVinculo, setSemVinculo] = useState(false)
  const [acao] = useState(criarAcaoOtimista)
  const sugestoes = (previa?.sugestoes ?? []).map((item) => ({
    id: item.id,
    nome: item.nome,
    descricao: "motivo" in item && typeof item.motivo === "string" ? item.motivo : null,
  }))

  const carregar = () => {
    if (servidor === null) return
    setFalha(null)
    setSemVinculo(false)
    setReais(null)
    servidor.carregarGrupos().then(
      (lista) => setReais(lista),
      (erroCarregar: unknown) => {
        if (erroCarregar instanceof FalhaDaEntrada && erroCarregar.status === 409) {
          setSemVinculo(true)
          return
        }
        setFalha("Não foi possível carregar os grupos agora.")
      },
    )
  }

  useEffect(carregar, [servidor])

  const entrar = (id: string) => {
    const jaEntrou = grupos.includes(id)
    if (servidor === null) {
      setGrupos((atual) => (jaEntrou ? atual.filter((item) => item !== id) : [...atual, id]))
      return
    }
    const proximos = jaEntrou ? grupos.filter((item) => item !== id) : [...grupos, id]
    void acao.executar(`grupo:${id}`, {
      aplicar: () => setGrupos(proximos),
      gravar: () => servidor.salvarInteresses(proximos),
      reverter: () => setGrupos(grupos),
      mensagemDaRecusa: () => "Não foi possível mudar sua participação. Tente de novo.",
    })
  }

  const itens: readonly { id: string; nome: string; descricao: string | null }[] =
    servidor === null
      ? (sugestoes as readonly { id: string; nome: string; descricao: string | null }[])
      : (reais ?? [])

  return (
    <Moldura
      titulo="Um grupo para começar?"
      apoio="Opcional. Você pode entrar agora e continuar depois."
      aoEnviar={() => concluir({ grupos, interesses: grupos })}
      acao={{ rotulo: grupos.length === 0 ? "Pular" : `Continuar com ${grupos.length}` }}
      secundaria={{ rotulo: "Pular", aoTocar: () => concluir({ grupos }) }}
    >
      {servidor !== null && semVinculo ? (
        <p className="pc-apoio" role="status">
          Seu cadastro ainda não foi confirmado. Os grupos aparecem quando a confirmação terminar.
        </p>
      ) : falha !== null ? (
        <p className="pc-apoio" role="alert">
          {falha}{" "}
          <button type="button" className="pc-link" onClick={carregar}>
            Tentar de novo
          </button>
        </p>
      ) : servidor !== null && reais === null ? (
        <p className="pc-apoio" role="status">
          Carregando os grupos da sua cidade…
        </p>
      ) : itens.length === 0 ? (
        <p className="pc-apoio">
          Ainda não há grupos públicos na sua cidade. Tudo bem, continue sem grupos.
        </p>
      ) : (
        <ul className="pc-lista f01-grupos" aria-live="polite">
          {itens.map((grupo) => {
            const entrou = grupos.includes(grupo.id)
            return (
              <li key={grupo.id} className="f01-grupo" data-grupo={grupo.id}>
                <span className="pc-linha-texto">
                  <span className="pc-linha-titulo">{grupo.nome}</span>
                  {grupo.descricao === null ? null : (
                    <span className="pc-apoio">{grupo.descricao}</span>
                  )}
                </span>
                <Botao
                  compacto
                  aria-pressed={entrou}
                  disabled={acao.gravando(`grupo:${grupo.id}`)}
                  onClick={() => entrar(grupo.id)}
                >
                  {entrou ? <Icone nome="check" /> : null}
                  {entrou ? "Entrou" : "Entrar"}
                </Botao>
              </li>
            )
          })}
        </ul>
      )}
    </Moldura>
  )
}
