import { useRouter } from "@tanstack/react-router"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavegacao } from "@/lib/navegacao/react"
import { Nota } from "@/src/pecas/pecas"
import {
  concluir as concluirEtapa,
  etapaAnterior,
  fracaoDoProgresso,
  type Progresso,
  progressoInicial,
  receberVerificacao,
  voltar as voltarEtapa,
} from "@/src/previa-f01/fluxo"
import { MolduraContexto } from "@/src/previa-f01/moldura"
import { TELAS_DA_ENTRADA } from "@/src/previa-f01/telas"
import "@/src/previa-f01/previa-f01.css"
import { ConfirmarIndicacao } from "@/src/negocios/ConfirmarIndicacao"
import { AceiteDeConviteDePrestador } from "./AceiteDeConviteDePrestador"
import { verificarCodigoEVinculo } from "./codigo-e-vinculo"
import { ProvedorDoServidorDaEntrada, type ServidorDaEntrada } from "./contexto"
import { paraServidor, progressoDoServidor, verificacaoDoStatus } from "./estado"
import {
  concluirEncerramento,
  type EstadoDoEncerramento,
  falharEncerramento,
  iniciarEncerramento,
  podeAvancarAposEncerramento,
} from "./guardas-da-entrada"
import { mensagemDoConvite } from "./mensagens"
import { retornoValido } from "./retorno"
import {
  aceitarConvite,
  aceitarTermos,
  carregarCidades,
  carregarEstados,
  carregarGrupos,
  consultarCpf,
  encerrarEntrada,
  enviarCodigo,
  enviarDocumento,
  iniciarGoogle,
  lerProgresso,
  lerVerificacao,
  type PreviewDoConvite,
  previewConvite,
  provisionar,
  registrarCombinado,
  salvarAvisos,
  salvarInteresses,
  salvarProgresso,
  verificarCodigo as verificarSoOCodigo,
} from "./servidor"

/**
 * A entrada de produção em `/app/entrar` (LAN-F01, lote B).
 *
 * A máquina de estados e as telas são as da prévia aprovada
 * (`src/previa-f01`); o que muda é a fonte de dados: rascunho no servidor,
 * código no e-mail pelas rotas `/api/app/entry`, CPF pelo servidor, catálogo de
 * cidades do banco e gravação canônica das etapas do fim. Nada de dado pessoal
 * na memória além do necessário: o e-mail em trânsito vive só neste componente
 * e nunca vai para o rascunho.
 */

// Igual a CODE_OF_CONDUCT_VERSION de packages/domain; um teste de escopo cobra a
// igualdade para o combinado não registrar outra versão sem ninguém notar.
const VERSAO_DO_CODIGO_DE_CONDUTA = 3

const MOMENTO_DO_PROVISIONAMENTO = {
  chegando: "arriving",
  morando: "resident",
  saindo: "leaving",
} as const

const retornoInicial =
  typeof window === "undefined"
    ? null
    : retornoValido(new URLSearchParams(window.location.search).get("redirect"))

/**
 * Token de um link externo da entrada: 32 bytes em hexadecimal, como o banco o grava. Vale para o
 * convite de prestador (`?prestador=`) e para a indicação de profissional (`?indicacao=`, V1-004).
 */
function tokenDoLinkExterno(parametro: "prestador" | "indicacao"): string | null {
  if (typeof window === "undefined") return null
  const ler = (valor: string | null): string | null => {
    const bruto = (valor ?? "").trim()
    return /^[0-9a-fA-F]{64}$/.test(bruto) ? bruto : null
  }
  const daBarra = ler(new URLSearchParams(window.location.search).get(parametro))
  if (daBarra !== null) return daBarra
  // O botão da tela de aceite manda a pessoa entrar com o retorno apontando de
  // volta ao aceite (retorno.ts): o token segue no endereço de retorno.
  if (retornoInicial === null) return null
  const noRetorno = new URL(retornoInicial, "https://bivaque.example.invalid")
  if (noRetorno.pathname !== "/app/entrar") return null
  return ler(noRetorno.searchParams.get(parametro))
}

/**
 * O caminho de um link externo na entrada: o aceite é o retorno depois do código, e nunca o funil
 * de membro (CPF, cidade, provisionamento). O convite de prestador e a indicação de profissional
 * usam o mesmo caminho; quem aceita a indicação precisa de sessão (V1-004), sem ser membro.
 */
const tokenDoPrestador = tokenDoLinkExterno("prestador")
const tokenDaIndicacao = tokenDoPrestador === null ? tokenDoLinkExterno("indicacao") : null
const conviteExterno = tokenDoPrestador ?? tokenDaIndicacao
const parametroDoConvite = tokenDoPrestador !== null ? "prestador" : "indicacao"
const retornoDoConvite =
  conviteExterno === null ? null : `/app/entrar?${parametroDoConvite}=${conviteExterno}`

export function TelaDeEntrada() {
  const navegacao = useNavegacao()
  const roteador = useRouter()
  const retorno = retornoInicial
  // Quem chega pelo retorno do aceite já começa no e-mail; quem abre o link do
  // convite vê o aceite primeiro e pede a entrada pelo botão.
  const [entrandoNoConvite, setEntrandoNoConvite] = useState(
    conviteExterno !== null && retornoDoConvite !== null && retorno === retornoDoConvite,
  )
  const [progresso, setProgresso] = useState<Progresso | null>(() =>
    entrandoNoConvite
      ? { ...progressoInicial(), via: "email", etapa: "conta", convite: false }
      : null,
  )
  const [autenticado, setAutenticado] = useState(false)
  const [reabrir, setReabrir] = useState(0)
  useEffect(() => {
    const atualizar = () => setReabrir((valor) => valor + 1)
    window.addEventListener("bivaque:autenticacao", atualizar)
    return () => window.removeEventListener("bivaque:autenticacao", atualizar)
  }, [])
  const [falha, setFalha] = useState<string | null>(null)
  const [tentar, setTentar] = useState<(() => void) | null>(null)
  const [provisionandoAgora, setProvisionandoAgora] = useState(false)
  const aceiteFeito = useRef(false)
  const encerramento = useRef<EstadoDoEncerramento>("idle")
  const tentativaDeCidade = useRef<Partial<Progresso> | null>(null)
  const concluirRef = useRef<(mudancas?: Partial<Progresso>) => Promise<void>>(async () => {})
  const emailEmTransito = useRef<string | null>(null)
  const codigoDoConvite = useRef<string | null>(null)
  const convitePreview = useRef<PreviewDoConvite | null>(null)
  const provisionando = useRef(false)
  const provisionado = useRef(false)
  const progressoRef = useRef<Progresso | null>(null)
  progressoRef.current = progresso

  // O link do convite chega como `/app/entrar?convite=CODIGO`. O código é
  // credencial: fica só na memória do fluxo e some da barra de endereço; o
  // rascunho guarda apenas o fato de a pessoa estar nesse caminho.
  const conviteDaUrl = useMemo(() => {
    const bruto = new URLSearchParams(window.location.search).get("convite") ?? ""
    const codigo = bruto
      .normalize("NFKC")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
    return /^[A-Z0-9]{8}$/.test(codigo) ? codigo : null
  }, [])

  // O roteador normaliza a URL ao montar; a leitura do erro precisa acontecer
  // aqui, na primeira renderização, como a do convite.
  const avisoDoProvedor = useMemo(
    () =>
      new URLSearchParams(window.location.search).get("erro") === "provedor"
        ? "Não foi possível entrar com o provedor agora. Tente de novo."
        : null,
    [],
  )

  // TROCA-005 — o convite de prestador (e, em V1-004, a indicação de profissional) chega pelo
  // mesmo endereço da entrada, com o token na busca; é um estado da entrada, não uma tela nova.

  useEffect(() => {
    if (conviteDaUrl === null) return
    codigoDoConvite.current = conviteDaUrl
    window.history.replaceState(null, "", window.location.pathname)
  }, [conviteDaUrl])

  // O token é credencial, como o código do convite de família: some da barra
  // assim que é lido, e o caminho do aceite segue na memória. O `redirect` que
  // trouxe a pessoa de volta ao aceite carrega o mesmo token, então sai junto —
  // nem a barra nem o histórico ficam com ele (M1 da revisão da correção 1).
  useEffect(() => {
    if (conviteExterno === null) return
    const url = new URL(window.location.href)
    if (
      !url.searchParams.has("prestador") &&
      !url.searchParams.has("indicacao") &&
      !url.searchParams.has("redirect")
    )
      return
    url.searchParams.delete("prestador")
    url.searchParams.delete("indicacao")
    url.searchParams.delete("redirect")
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`)
  }, [])

  const servidor = useMemo<ServidorDaEntrada>(
    () => ({
      emailEmTransito,
      codigoDoConvite,
      convitePreview,
      previewConvite,
      registrarConvite: (codigo) => {
        codigoDoConvite.current = codigo
      },
      enviarCodigo,
      verificarCodigo: async (codigo) => {
        // O convidado prestador não é membro de cidade: a conferência de vínculo
        // é do funil de membro, e o convite segue para o aceite.
        const email = emailEmTransito.current ?? ""
        const resultado =
          conviteExterno === null
            ? await verificarCodigoEVinculo(email, codigo)
            : await verificarSoOCodigo(email, codigo)
        if (resultado.estado === "membro") {
          // Quem já tem vínculo não grava rascunho nem provisiona de novo; a
          // abertura relê o progresso e segue a etapa canônica do servidor
          // (o Início, ou a etapa pendente depois da prévia).
          provisionado.current = true
          setAutenticado(true)
          setReabrir((valor) => valor + 1)
        } else if (resultado.estado === "autenticado") {
          setAutenticado(true)
        } else if (resultado.estado === "verificacao-indisponivel") {
          setFalha("Não foi possível conferir seu vínculo agora. Tente de novo.")
          setTentar(() => () => window.location.reload())
        }
        return resultado
      },
      consultarCpf,
      carregarEstados,
      carregarCidades,
      carregarGrupos,
      salvarInteresses,
      registrarCombinado,
      salvarAvisos,
      enviarDocumento,
      iniciarGoogle,
      aceitarConvite,
    }),
    [],
  )

  // ── abertura: sessão, rascunho e verificação ──────────────────────────────
  // biome-ignore lint/correctness/useExhaustiveDependencies: o retorno OAuth solicita nova leitura
  useEffect(() => {
    // O convite de prestador não tem rascunho nem verificação de membro: a
    // entrada só pede o e-mail e o código, e o aceite é a tela da vez.
    if (conviteExterno !== null) return
    let ativo = true
    lerProgresso()
      .then(async (resposta) => {
        if (!ativo) return
        const doServidor = progressoDoServidor(resposta)
        if (!resposta.autenticado) {
          // Quem chegou pelo link do convite começa a porta já no contexto do
          // convite; o código já está na memória, não no rascunho.
          setProgresso(
            conviteDaUrl === null
              ? doServidor
              : { ...doServidor, convite: true, via: "email", etapa: "conta" },
          )
          return
        }
        setAutenticado(true)
        try {
          const verificacao = await lerVerificacao()
          if (!ativo) return
          if (verificacao.membroDaCidade) {
            // Vínculo é fato canônico: o provisionamento já aconteceu. O
            // servidor devolve a etapa pendente (a prévia, quando o rascunho
            // sobreviveu como marcador); não se força o Início e não se
            // provisiona de novo.
            provisionado.current = true
            setProgresso(doServidor)
            return
          }
          setProgresso(receberVerificacao(doServidor, verificacaoDoStatus(verificacao.status)))
        } catch {
          if (!ativo) return
          // Falha ao conferir o vínculo não é "faltou dado do cadastro": é
          // leitura indisponível, com a mesma mensagem fixa e Tentar de novo.
          setFalha("Não foi possível conferir seu vínculo agora. Tente de novo.")
          setTentar(() => () => window.location.reload())
          setProgresso(doServidor)
        }
      })
      .catch(() => {
        if (!ativo) return
        setFalha("Não foi possível abrir a entrada agora. Verifique a conexão.")
        setProgresso(progressoInicial())
        setTentar(() => () => window.location.reload())
      })
    return () => {
      ativo = false
    }
  }, [conviteDaUrl, reabrir])

  // ── salva o rascunho a cada mudança de etapa (com atraso curto) ───────────
  useEffect(() => {
    if (progresso === null || !autenticado) return
    // Convite de prestador não é cadastro de membro: nada de rascunho de entrada.
    if (conviteExterno !== null) return
    // Depois do provisionamento o rascunho deixou de ser escrito: a etapa
    // seguinte vive nas tabelas canônicas. Salvar aqui recriaria a linha que o
    // provisionamento transformou em marcador.
    if (provisionado.current) return
    if (progresso.etapa === "conta") return
    if (progresso.etapa === "inicio") return
    const salvar = window.setTimeout(() => {
      void salvarProgresso(paraServidor(progresso)).catch(() => {
        setFalha(
          "Não conseguimos salvar seu progresso agora. Vamos tentar de novo no próximo passo.",
        )
        setTentar(null)
      })
    }, 500)
    return () => window.clearTimeout(salvar)
  }, [progresso, autenticado])

  // ── consulta do vínculo enquanto a pessoa espera ──────────────────────────
  useEffect(() => {
    if (progresso === null || progresso.verificacao !== "consultando") return
    let ativo = true
    const consultar = async () => {
      try {
        const verificacao = await lerVerificacao()
        if (!ativo) return
        if (verificacao.membroDaCidade) {
          setProgresso((atual) => (atual === null ? atual : { ...atual, etapa: "inicio" }))
          return
        }
        setProgresso((atual) =>
          atual === null
            ? atual
            : receberVerificacao(atual, verificacaoDoStatus(verificacao.status)),
        )
      } catch {
        // Falha passageira: a próxima volta tenta de novo; a tela continua na espera.
      }
    }
    void consultar()
    const intervalo = window.setInterval(() => {
      void consultar()
    }, 3000)
    return () => {
      ativo = false
      window.clearInterval(intervalo)
    }
  }, [progresso?.etapa, progresso?.verificacao, progresso])

  // ── provisiona assim que o vínculo confirma, uma vez ──────────────────────
  // Devolve `true` só quando o servidor confirmou o provisionamento. A prévia da
  // cidade não avança sem isso: falha fica na mesma etapa, com a mensagem fixa e
  // o "Tentar de novo".
  const provisionarDoRascunho = useCallback(async (atual: Progresso): Promise<boolean> => {
    if (provisionado.current) return true
    if (provisionando.current) return false
    if (atual.nome === null || atual.cidadeIbge === null || atual.momento === null) {
      setFalha("Faltou algum dado do cadastro. Volte e confira nome, cidade e momento.")
      setTentar(null)
      return false
    }
    provisionando.current = true
    setProvisionandoAgora(true)
    try {
      await provisionar({
        ibgeCode: atual.cidadeIbge,
        displayName: `${atual.nome.nome} ${atual.nome.sobrenome}`.trim(),
        moment: MOMENTO_DO_PROVISIONAMENTO[atual.momento],
        ...(atual.momento === "chegando" && atual.dataChegada !== null
          ? { arrivalDate: atual.dataChegada }
          : {}),
        ...(atual.momento === "saindo" && atual.dataSaida !== null
          ? { departureDate: atual.dataSaida }
          : {}),
        ...(atual.momento === "saindo" && atual.destinoIbge !== null
          ? { destinationIbgeCode: atual.destinoIbge }
          : {}),
      })
      provisionado.current = true
      setFalha(null)
      setTentar(null)
      setProgresso((anterior) =>
        anterior === null ? anterior : receberVerificacao(anterior, "confirmada"),
      )
      return true
    } catch {
      setFalha("Não foi possível confirmar seu cadastro agora. Tente de novo.")
      // A nova tentativa refaz o fluxo completo com os mesmos dados submetidos:
      // o progresso já guarda cidade, momento e datas, e a ação é idempotente.
      setTentar(() => () => {
        const submetido = tentativaDeCidade.current
        if (submetido !== null) {
          void concluirRef.current(submetido)
          return
        }
        // Provisionamento automático ao abrir Grupos: completa a confirmação e
        // só então segue o fluxo, sem pular o portão.
        void provisionarDoRascunho(progressoRef.current ?? atual).then((ok) => {
          if (ok) void concluirRef.current({ verificacao: "confirmada" })
        })
      })
      return false
    } finally {
      provisionando.current = false
      setProvisionandoAgora(false)
    }
  }, [])

  useEffect(() => {
    if (progresso === null || !autenticado) return
    if (provisionado.current) return
    if (progresso.convite) return
    if (progresso.etapa !== "grupos") return
    if (progresso.verificacao !== "confirmada") return
    void provisionarDoRascunho(progresso)
  }, [progresso, autenticado, provisionarDoRascunho])

  // ── fim do fluxo: entra no app ────────────────────────────────────────────
  useEffect(() => {
    if (progresso?.etapa === "inicio") {
      if (retorno?.startsWith("/app/")) {
        void navegacao.materializarEntrada(roteador.state.location.state).then(() => {
          roteador.history.push(retorno)
        })
      } else if (retorno) window.location.assign(retorno)
      else void navegacao.irPara("inicio")
    }
  }, [progresso?.etapa, navegacao, roteador])

  const concluir = useCallback(
    async (mudancas?: Partial<Progresso>) => {
      const atual = progressoRef.current
      if (atual === null) return
      let base = atual
      // O convite de prestador fecha a entrada na própria Conta: nunca o funil
      // de membro, e o token não volta para a barra de endereço.
      if (conviteExterno !== null && atual.etapa === "conta") {
        setFalha(null)
        setTentar(null)
        setEntrandoNoConvite(false)
        return
      }

      // Aceite dos três documentos: o POST existente sai só depois da sessão e
      // de uma ação explícita (código, Google/Apple ou retorno OAuth sem aceite).
      // A intenção nunca vira flag do rascunho, então não se repete na retomada.
      if (atual.etapa === "conta" && mudancas?.aceitePendente === false && !aceiteFeito.current) {
        try {
          await aceitarTermos()
          await registrarCombinado(VERSAO_DO_CODIGO_DE_CONDUTA)
          aceiteFeito.current = true
        } catch {
          setFalha("Não conseguimos registrar seu aceite agora. Tente de novo.")
          setTentar(() => () => {
            void concluir(mudancas)
          })
          return
        }
      }

      // A cidade é o portão do provisionamento: sem a confirmação do servidor
      // os grupos não aparecem e a etapa não avança.
      if (atual.etapa === "cidade" && !atual.convite) {
        // Guarda a submissão ANTES de chamar o servidor: num 503 a tela mantém
        // cidade, momento e datas, e "Tentar de novo" repete a mesma ação.
        const submetido = { ...atual, ...mudancas }
        tentativaDeCidade.current = mudancas ?? null
        progressoRef.current = submetido
        base = submetido
        setProgresso(submetido)
        const confirmado = await provisionarDoRascunho(submetido)
        if (!confirmado) return
      }

      // Convite familiar: o aceite provisiona o vínculo com a cidade de quem
      // convidou, sem CPF nem cidade.
      if (atual.etapa === "conta" && atual.convite) {
        const codigo = codigoDoConvite.current
        const nome = mudancas?.nome ?? atual.nome
        if (codigo === null || nome === null) {
          setFalha("O convite se perdeu nesta sessão. Volte e entre de novo com o código.")
          return
        }
        try {
          await aceitarConvite({ codigo, nome: `${nome.nome} ${nome.sobrenome}`.trim() })
          codigoDoConvite.current = null
          aceiteFeito.current = true
          provisionado.current = true
        } catch (falha) {
          setFalha(mensagemDoConvite(falha))
          setTentar(() => () => {
            void concluir(mudancas)
          })
          return
        }
      }

      // Fim da entrada: só se chega à Início depois do DELETE 200. Um toque
      // repetido enquanto a limpeza corre é ignorado pela guarda; 503 mantém o
      // passo e devolve "Tentar de novo".
      if (atual.etapa === "grupos") {
        if (encerramento.current === "em-curso") return
        if (encerramento.current !== "feito") {
          encerramento.current = iniciarEncerramento(encerramento.current)
          try {
            await encerrarEntrada()
            encerramento.current = concluirEncerramento(encerramento.current)
          } catch {
            encerramento.current = falharEncerramento(encerramento.current)
            setFalha("Não foi possível fechar a entrada agora. Tente de novo.")
            setTentar(() => () => {
              void concluir(mudancas)
            })
            return
          }
        }
        if (!podeAvancarAposEncerramento(encerramento.current)) return
      }

      setFalha(null)
      setTentar(null)
      setProgresso(concluirEtapa(base, mudancas))
    },
    [provisionarDoRascunho],
  )
  concluirRef.current = concluir

  const voltar = useCallback(() => {
    setProgresso((atual) => (atual === null ? atual : voltarEtapa(atual)))
  }, [])

  const anterior = progresso === null ? null : etapaAnterior(progresso)
  const contexto = useMemo(
    () =>
      progresso === null
        ? null
        : {
            etapa: progresso.etapa,
            concluidas: progresso.concluidas,
            fracao: fracaoDoProgresso(progresso),
            aoVoltar: anterior === null ? null : voltar,
            verificacao: progresso.verificacao,
          },
    [progresso, anterior, voltar],
  )

  if (tokenDaIndicacao !== null && !entrandoNoConvite) {
    return (
      <ConfirmarIndicacao
        token={tokenDaIndicacao}
        aoEntrar={() => {
          setProgresso({ ...progressoInicial(), via: "email", etapa: "conta", convite: false })
          setEntrandoNoConvite(true)
        }}
      />
    )
  }

  if (tokenDoPrestador !== null && !entrandoNoConvite) {
    return (
      <AceiteDeConviteDePrestador
        token={tokenDoPrestador}
        aoEntrar={() => {
          // O aceite é um estado da ENTRADA, não um endereço novo: o token fica
          // na memória (constante do módulo e o retorno já lido) para não viajar
          // na barra nem no histórico (M1 da revisão da correção 1).
          setProgresso({ ...progressoInicial(), via: "email", etapa: "conta", convite: false })
          setEntrandoNoConvite(true)
        }}
      />
    )
  }

  if (progresso === null || contexto === null) {
    return (
      <main className="pc f01" data-etapa="abertura">
        <p className="pc-apoio" role="status">
          Abrindo a entrada…
        </p>
      </main>
    )
  }

  const conteudo =
    progresso.etapa === "inicio"
      ? null
      : (() => {
          const Tela = TELAS_DA_ENTRADA[progresso.etapa]
          return (
            <Tela
              progresso={progresso}
              concluir={(mudancas) => {
                void concluir(mudancas)
              }}
              atualizar={(mudancas) => {
                setProgresso((anterior) =>
                  anterior === null ? anterior : { ...anterior, ...mudancas },
                )
              }}
              voltar={voltar}
              avisoDoProvedor={avisoDoProvedor}
              provisionando={provisionandoAgora}
              erro={() => {
                // O funil anônimo da prévia não existe no caminho de produção.
              }}
            />
          )
        })()

  return (
    <ProvedorDoServidorDaEntrada servidor={servidor}>
      <MolduraContexto.Provider value={contexto}>
        <div className="pc f01" data-etapa={progresso.etapa}>
          {falha === null ? null : (
            <div className="f01-falha" role="alert">
              <Nota icone="error">{falha}</Nota>
              {tentar === null ? null : (
                <button type="button" className="pc-link" onClick={() => tentar()}>
                  Tentar de novo
                </button>
              )}
            </div>
          )}
          <div key={progresso.etapa} className="pc-entra">
            {conteudo}
          </div>
        </div>
      </MolduraContexto.Provider>
    </ProvedorDoServidorDaEntrada>
  )
}
