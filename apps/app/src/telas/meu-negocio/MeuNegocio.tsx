import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { type ReactNode, type Ref, useEffect, useRef, useState } from "react"
import type { MinhaFicha } from "@/lib/dados/negocios"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import {
  Botao,
  BotaoIcone,
  classeDaLista,
  Esqueleto,
  Estado,
  Etiqueta,
  Faixa,
  Icon,
  LinhaAjuste,
  Lista,
  ListaEDetalhe,
  Painel,
  Progresso,
  useAvisos,
  useDisposicao,
  useRolagemGuardada,
  useTeclado,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { criarReleituraUnica, semRedeNaConsulta } from "@/src/meu-negocio/acoes"
import {
  useAtendimentoDoNegocio,
  useContaDoNegocio,
  useMinhaFicha,
} from "@/src/meu-negocio/consulta"
import {
  type AcaoDaPagina,
  acaoAoAbrirParte,
  acaoAoAbrirPrevia,
  acaoAoCriar,
  acaoAoFechar,
  acaoDaSeta,
  type EstadoDaPagina,
  lerEstadoDaPagina,
} from "@/src/meu-negocio/navegacao"
import {
  type Complemento,
  descartaTelefoneAoFechar,
  type Parte,
  type ParteId,
  partePreenchida,
  partesDaConta,
  primeiraParteFaltando,
  progressoDaPagina,
  resumoDaParte,
} from "@/src/meu-negocio/partes"
import { type EstadoDoContato, montarPrevia } from "@/src/meu-negocio/previa"
import {
  acompanharRascunhos,
  apagarRascunhoDaParte,
  guardarRascunhoDaParte,
  lerRascunhos,
  limparRascunhos,
  type RascunhoDeParte,
  type Rascunhos,
  rascunhoDaParte,
} from "@/src/meu-negocio/rascunho"
import { limparLinhaPorSeta } from "@/src/navegacao/teclado"
import { descricaoDaFalha } from "@/src/negocios/falha"
import { estadoParaAssumir } from "@/src/negocios/ficha"
import { escopoDaConta } from "@/src/sessao/cache"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { SemConexao } from "@/src/telas/negocios/FalhaDeLeitura"
import { PreviaDaFicha } from "@/src/telas/negocios/Ficha"
import { FaltaUmPasso } from "@/src/telas/voce/FaltaUmPasso"
import { saidaDePermissao, telaDaLeitura } from "@/src/voce/falha"
import { useFaltaUmPasso } from "@/src/voce/falta-um-passo"
import { CriarFicha } from "./CriarFicha"
import { EditorDaFicha } from "./EditorDaFicha"
import { EditorDeAlcance } from "./EditorDeAlcance"
import { EditorDeFotos } from "./EditorDeFotos"
import { EditorDeServicos } from "./EditorDeServicos"
import { EditorDeTelefone, type EnviadoDoTelefone, telefoneDoCampo } from "./EditorDeTelefone"
import {
  EditorDeAtendimento,
  EditorDeFerias,
  EditorDePagamento,
  HojeNaoAtendo,
} from "./EditoresDeAtendimento"
import { EditorDeBairros, EditorDeHorario } from "./EditoresDeTexto"
import { HojeDoDono } from "./HojeDoDono"
import { ProcurarNegocio } from "./ProcurarNegocio"

function Carregando() {
  return (
    <div
      className="mx-auto grid w-full max-w-2xl gap-4 px-4 pt-6"
      role="status"
      aria-label="Carregando"
    >
      <Esqueleto variante="titulo" />
      <Esqueleto variante="cartao" />
      <Esqueleto variante="cartao" />
    </div>
  )
}

function CabecalhoDaParte({
  titulo,
  descricao,
  aoVoltar,
  rotuloVoltar,
  tituloRef,
  children,
}: {
  titulo: string
  descricao?: string
  aoVoltar: () => void
  rotuloVoltar: string
  tituloRef?: Ref<HTMLHeadingElement>
  children?: ReactNode
}) {
  return (
    <header className="flex items-start gap-2">
      <BotaoIcone icone="arrow_back" rotulo={rotuloVoltar} onClick={aoVoltar} />
      <div className="min-w-0 flex-1 pt-2">
        <h1
          ref={tituloRef}
          tabIndex={tituloRef === undefined ? undefined : -1}
          className={cn("disp text-titulo-2 wrap-break-word", tituloRef && "outline-none")}
        >
          {titulo}
        </h1>
        {descricao !== undefined && descricao !== "" && (
          <p className="mt-1 text-corpo-p text-muted-foreground wrap-break-word">{descricao}</p>
        )}
        {children}
      </div>
    </header>
  )
}

function AvisoDeAlcance({ aoAbrir }: { aoAbrir: () => void }) {
  return (
    <Faixa
      icone="map"
      tom="ceu"
      acao={
        <Botao variante="texto" tamanho="p" onClick={aoAbrir}>
          Abrir Alcance
        </Botao>
      }
    >
      Sua página ainda não aparece na busca. Ligue o alcance de atendimento para ela aparecer na
      cidade.
    </Faixa>
  )
}

function ListaDePartes({
  partes,
  ficha,
  complemento,
  rascunhos,
  parteAberta,
  aoAbrir,
}: {
  partes: readonly Parte[]
  ficha: MinhaFicha
  complemento: Complemento
  rascunhos: Rascunhos
  parteAberta: ParteId | null
  aoAbrir: (id: ParteId) => void
}) {
  return (
    <Lista variante="linhas" className="mx-0">
      {partes.map((parte) => {
        const temRascunho = rascunhos[parte.id] !== undefined
        const preenchida = partePreenchida(parte.id, ficha, complemento)
        const resumo = resumoDaParte(parte.id, ficha, complemento)
        const texto = temRascunho
          ? "Você começou e não salvou"
          : resumo !== ""
            ? resumo
            : parte.progresso
              ? "Falta preencher"
              : "Toque para ajustar"
        const icone: "check_circle" | "add_circle" | "chevron_right" = parte.progresso
          ? preenchida
            ? "check_circle"
            : "add_circle"
          : "chevron_right"
        return (
          <div key={parte.id} data-linha={parte.id}>
            <LinhaAjuste
              icone={parte.icone}
              titulo={parte.nome}
              desc={texto}
              className={cn(
                parte.id === "ficha" && "[&_b+span]:truncate",
                (temRascunho || (parte.progresso && !preenchida)) &&
                  "[&_b+span]:font-semibold [&_b+span]:text-aviso",
              )}
              atual={parteAberta === parte.id}
              onClick={() => aoAbrir(parte.id)}
              direita={
                <Icon
                  name={icone}
                  fill={parte.progresso && preenchida}
                  className={cn(
                    parte.progresso && preenchida ? "text-primary" : "text-muted-foreground",
                  )}
                />
              }
            />
          </div>
        )
      })}
    </Lista>
  )
}

/** `/meu-negocio` (F07): a página do próprio negócio — lista de partes, editor e prévia. */
export function MeuNegocio() {
  const escopo = escopoDaConta()
  const disposicao = useDisposicao()
  const umaColuna = disposicao.umaColuna
  const emColuna = !umaColuna
  const navegar = useNavigate() as unknown as (opcoes: {
    href: string
    replace?: boolean
    state?: (anterior: unknown) => Record<string, unknown>
  }) => unknown
  const router = useRouter()
  const localizacao = useLocation()
  const avisar = useAvisos()
  const raiz = useRef<HTMLDivElement>(null)
  const tituloEditor = useRef<HTMLHeadingElement>(null)
  const parteAnterior = useRef<ParteId | null>(null)
  const montado = useRef(true)
  const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()

  const nivelQueFalta = useFaltaUmPasso()
  const consulta = useMinhaFicha(escopo)
  const ficha = consulta.data?.ficha ?? null
  const tipoDaConta = consulta.data?.tipoDaConta
  const categorias = consulta.data?.categorias ?? []
  const contaConsulta = useContaDoNegocio(escopo, ficha !== null)
  const atendimentoConsulta = useAtendimentoDoNegocio(
    escopo,
    ficha !== null && tipoDaConta === "prestador",
  )

  const [rascunhos, setRascunhos] = useState<Rascunhos>(() => lerRascunhos(escopo))
  const [foneDigitado, setFoneDigitado] = useState<string | null>(null)

  const rolagemLista = useRolagemGuardada("meu-negocio:partes")
  const rolagemPrevia = useRolagemGuardada("meu-negocio:previa")

  // O rascunho vive em memória, por conta, e some ao sair da tela; qualquer
  // limpeza (inclusive a confirmação de um envio antigo) chega pelo módulo.
  useEffect(() => {
    montado.current = true
    setRascunhos(lerRascunhos(escopo))
    const parar = acompanharRascunhos(escopo, () => setRascunhos(lerRascunhos(escopo)))
    return () => {
      montado.current = false
      parar()
      limparRascunhos(escopo)
    }
  }, [escopo])

  const partes = ficha === null ? [] : partesDaConta(tipoDaConta)
  const estadoDaUrl = lerEstadoDaPagina(
    localizacao.searchStr,
    partes.map((parte) => parte.id),
  )
  const previaAberta = umaColuna && estadoDaUrl.previa
  const estadoDaNavegacao: EstadoDaPagina = {
    parte: estadoDaUrl.parte,
    previa: previaAberta,
    novo: ficha === null && estadoDaUrl.novo,
  }
  const parteAberta = estadoDaUrl.parte
  const parteAtual = partes.find((parte) => parte.id === parteAberta) ?? null

  const executarAcao = (acao: AcaoDaPagina) => {
    if (acao.tipo === "voltar") {
      router.history.back()
      return
    }
    void navegar({
      href: acao.href,
      ...(acao.replace ? { replace: true } : {}),
      ...(acao.dentroDeMeuNegocio
        ? {
            state: (anterior: unknown) => Object.assign({}, anterior, { dentroDeMeuNegocio: true }),
          }
        : {}),
    })
  }

  const fecharParte = () => executarAcao(acaoAoFechar(localizacao.state, podeVoltar))
  const setaDaTela = () =>
    executarAcao(acaoDaSeta(estadoDaNavegacao, localizacao.state, podeVoltar))

  const abrir = (id: ParteId) => {
    limparLinhaPorSeta()
    if (id === "telefone") setFoneDigitado(null)
    executarAcao(acaoAoAbrirParte(id, estadoDaNavegacao, localizacao.state))
  }

  const abrirPrevia = () => executarAcao(acaoAoAbrirPrevia(estadoDaNavegacao, localizacao.state))

  const atualizarRascunho = (parte: ParteId, rascunho: RascunhoDeParte | null) => {
    if (!montado.current) return
    guardarRascunhoDaParte(escopo, parte, rascunho)
  }

  const parteAtualRef = useRef<ParteId | null>(parteAtual?.id ?? null)
  parteAtualRef.current = parteAtual?.id ?? null
  const fecharRef = useRef(fecharParte)
  fecharRef.current = fecharParte
  const foneAtualRef = useRef<string | null>(foneDigitado)
  foneAtualRef.current = foneDigitado

  const concluirDaParte = (parte: ParteId, aviso: string) => {
    if (!montado.current || parteAtualRef.current !== parte) return
    avisar({ texto: aviso })
  }

  const concluirEFecharDaParte = (parte: ParteId, aviso: string) => {
    if (!montado.current || parteAtualRef.current !== parte) return
    avisar({ texto: aviso })
    fecharRef.current()
  }

  const concluirTelefone = (aviso: string, enviado: EnviadoDoTelefone) => {
    if (!montado.current || parteAtualRef.current !== "telefone") return
    const conta = contaConsulta.data
    const digitadoAtual =
      foneAtualRef.current ?? (conta === undefined ? "" : telefoneDoCampo(conta))
    // O "público" já foi conferido pelo rascunho enviado; aqui só o número
    // digitado durante o envio decide se a parte ainda pode fechar.
    if (digitadoAtual.trim() !== enviado.valor) return
    avisar({ texto: aviso })
    fecharRef.current()
  }

  // Abrir foca o título do editor; fechar devolve o foco à linha da parte.
  // Fechar o Telefone também descarta o rascunho de "público".
  useEffect(() => {
    const anterior = parteAnterior.current
    parteAnterior.current = parteAberta
    if (descartaTelefoneAoFechar(anterior, parteAberta)) {
      setFoneDigitado(null)
      apagarRascunhoDaParte(escopo, "telefone")
    }
    if (parteAberta !== null) {
      tituloEditor.current?.focus({ preventScroll: true })
      return
    }
    if (anterior !== null) {
      const linha = raiz.current?.querySelector<HTMLButtonElement>(
        `[data-linha="${CSS.escape(anterior)}"] button`,
      )
      if (linha !== null && linha !== undefined) {
        linha.scrollIntoView({ block: "nearest" })
        linha.focus({ preventScroll: true })
      }
    }
  }, [parteAberta, escopo])

  const listaVisivel = emColuna && ficha !== null && parteAberta === null
  useTeclado(
    listaVisivel ? partes.map((parte) => parte.id) : [],
    "",
    (id) => {
      if (!listaVisivel) return
      abrir(id as ParteId)
    },
    emColuna && ficha !== null && parteAberta !== null ? fecharParte : undefined,
    emColuna && ficha !== null,
  )

  const refetchRef = useRef(consulta.refetch)
  refetchRef.current = consulta.refetch
  const aoFalharImagem = useRef(
    criarReleituraUnica(() => {
      void refetchRef.current()
    }),
  ).current

  const tela = telaDaLeitura(consulta)
  const semRede = semRedeNaConsulta(consulta)

  if (semRede) {
    return (
      <div className={cn(umaColuna ? "-mx-4 min-w-0" : "h-full overflow-y-auto")}>
        <SemConexao tentar={() => void consulta.refetch()} className="mx-auto max-w-2xl" />
      </div>
    )
  }

  if (tela === "carregando") {
    return <Carregando />
  }

  if (tela === "sem-permissao") {
    const saida = saidaDePermissao(consulta.error)
    return (
      <div className={cn(umaColuna ? "-mx-4 min-w-0" : "h-full overflow-y-auto")}>
        <Estado
          tipo="sem-permissao"
          titulo="Não foi possível abrir o seu negócio"
          descricao={descricaoDaFalha(consulta.error)}
          acao={saida.rotulo}
          onAcao={() => void navegar({ href: saida.caminho })}
          className="mx-auto max-w-2xl"
        />
      </div>
    )
  }
  if (tela === "sem-conexao" || tela === "erro" || tela === "indisponivel") {
    return (
      <div className={cn(umaColuna ? "-mx-4 min-w-0" : "h-full overflow-y-auto")}>
        <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
      </div>
    )
  }
  if (consulta.data === undefined) return <Carregando />

  const complemento: Complemento = {
    conta: contaConsulta.data,
    atendimento: atendimentoConsulta.data,
  }
  const alcanceDesligado =
    tipoDaConta === "prestador" && atendimentoConsulta.data?.alcanceAtivo === false
  const estadoDoContato: EstadoDoContato =
    contaConsulta.data !== undefined
      ? "pronto"
      : contaConsulta.isError || contaConsulta.fetchStatus === "paused"
        ? "indisponivel"
        : "carregando"

  // Ficha ainda não existe: o começo do cadastro com os campos que a API pede.
  // Conta de membro procura antes: o negócio pode já estar no Bivaque, e aí é assumir.
  if (ficha === null) {
    const criando = estadoDaUrl.novo || tipoDaConta === "prestador"
    const criar =
      criando && tipoDaConta !== "prestador" && nivelQueFalta !== null ? (
        <div className="-mx-6">
          <FaltaUmPasso
            acao="negocio"
            nivel={nivelQueFalta}
            depois={localizacao.pathname + localizacao.searchStr}
            fechar={setaDaTela}
            cabecalho={(titulo) => (
              <div className="px-6 pb-4">
                <CabecalhoDaParte
                  titulo={titulo}
                  aoVoltar={setaDaTela}
                  rotuloVoltar="Voltar para a busca"
                />
              </div>
            )}
          />
        </div>
      ) : !criando ? (
        <>
          <CabecalhoDaParte
            titulo="Qual é o seu negócio?"
            descricao="Se ele já aparece no Bivaque, peça para cuidar da página. Se não, inclua agora."
            aoVoltar={setaDaTela}
            rotuloVoltar="Voltar para Você"
          />
          <ProcurarNegocio
            aoEscolher={(id) => {
              const href = caminhoComParametros("negocio", { id })
              if (href !== null) void navegar({ href, state: estadoParaAssumir })
            }}
            aoIncluir={(nome) => {
              const atual = rascunhoDaParte(rascunhos, "ficha")
              if (nome !== "") {
                atualizarRascunho("ficha", {
                  tipo: "ficha",
                  nome: [...nome].slice(0, 80).join(""),
                  categoria: atual?.categoria ?? "",
                  descricao: atual?.descricao ?? "",
                })
              }
              executarAcao(acaoAoCriar())
            }}
          />
        </>
      ) : (
        <>
          <CabecalhoDaParte
            titulo="Crie sua página de negócio"
            descricao="Primeiro o nome, a categoria e uma apresentação. Você completa o resto depois."
            aoVoltar={setaDaTela}
            rotuloVoltar={estadoDaUrl.novo ? "Voltar para a busca" : "Voltar para Você"}
          />
          <CriarFicha
            escopo={escopo}
            categorias={categorias}
            tipoDaConta={tipoDaConta ?? "membro"}
            rascunho={rascunhoDaParte(rascunhos, "ficha")}
            aoMudar={(rascunho) => atualizarRascunho("ficha", rascunho)}
            aoCriar={(aviso) => {
              avisar({ texto: aviso })
              if (montado.current && estadoDaUrl.novo) fecharParte()
            }}
          />
        </>
      )
    return umaColuna ? (
      <div ref={raiz} className="-mx-4 min-w-0">
        <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pb-10">{criar}</div>
      </div>
    ) : (
      <div className="h-full overflow-y-auto px-6 pt-4 pb-6">
        <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6">{criar}</div>
      </div>
    )
  }

  const progresso = progressoDaPagina(ficha)
  const faltando = primeiraParteFaltando(ficha)

  const previa = montarPrevia({
    ficha,
    categorias,
    conta: contaConsulta.data,
    estadoDoContato,
    atendimento: atendimentoConsulta.data,
    rascunhos,
    telefoneDigitado:
      parteAberta === "telefone"
        ? (foneDigitado ??
          (contaConsulta.data === undefined ? null : telefoneDoCampo(contaConsulta.data)))
        : null,
  })

  const renderizarEditor = (parte: Parte) => {
    switch (parte.id) {
      case "ficha":
        return (
          <EditorDaFicha
            escopo={escopo}
            ficha={ficha}
            categorias={categorias}
            tipoDaConta={tipoDaConta ?? "membro"}
            rascunho={rascunhoDaParte(rascunhos, "ficha")}
            aoMudar={(rascunho) => atualizarRascunho("ficha", rascunho)}
            aoConcluir={(aviso) => concluirEFecharDaParte("ficha", aviso)}
          />
        )
      case "servicos":
        return (
          <EditorDeServicos
            escopo={escopo}
            ficha={ficha}
            rascunho={rascunhoDaParte(rascunhos, "servicos")}
            aoMudar={(rascunho) => atualizarRascunho("servicos", rascunho)}
            aoConcluir={(aviso) => concluirDaParte("servicos", aviso)}
          />
        )
      case "fotos":
        return (
          <EditorDeFotos
            escopo={escopo}
            ficha={ficha}
            rascunho={rascunhoDaParte(rascunhos, "fotos")}
            aoMudar={(rascunho) => atualizarRascunho("fotos", rascunho)}
            aoConcluir={(aviso) => concluirDaParte("fotos", aviso)}
            aoFalharImagem={aoFalharImagem}
          />
        )
      case "horario":
        return (
          <EditorDeHorario
            escopo={escopo}
            ficha={ficha}
            rascunho={rascunhoDaParte(rascunhos, "horario")}
            aoMudar={(rascunho) => atualizarRascunho("horario", rascunho)}
            aoConcluir={(aviso) => concluirEFecharDaParte("horario", aviso)}
          />
        )
      case "bairros":
        return (
          <EditorDeBairros
            escopo={escopo}
            ficha={ficha}
            rascunho={rascunhoDaParte(rascunhos, "bairros")}
            aoMudar={(rascunho) => atualizarRascunho("bairros", rascunho)}
            aoConcluir={(aviso) => concluirEFecharDaParte("bairros", aviso)}
          />
        )
      case "atendimento":
        return (
          <EditorDeAtendimento
            escopo={escopo}
            ficha={ficha}
            rascunho={rascunhoDaParte(rascunhos, "atendimento")}
            aoMudar={(rascunho) => atualizarRascunho("atendimento", rascunho)}
            aoConcluir={(aviso) => concluirEFecharDaParte("atendimento", aviso)}
          />
        )
      case "pagamento":
        return (
          <EditorDePagamento
            escopo={escopo}
            ficha={ficha}
            rascunho={rascunhoDaParte(rascunhos, "pagamento")}
            aoMudar={(rascunho) => atualizarRascunho("pagamento", rascunho)}
            aoConcluir={(aviso) => concluirEFecharDaParte("pagamento", aviso)}
          />
        )
      case "ferias":
        return (
          <EditorDeFerias
            escopo={escopo}
            ficha={ficha}
            rascunho={rascunhoDaParte(rascunhos, "ferias")}
            aoMudar={(rascunho) => atualizarRascunho("ferias", rascunho)}
            aoConcluir={(aviso) => concluirEFecharDaParte("ferias", aviso)}
          />
        )
      case "telefone": {
        if (semRedeNaConsulta(contaConsulta)) {
          return <SemConexao tentar={() => void contaConsulta.refetch()} />
        }
        if (contaConsulta.isPending && contaConsulta.data === undefined) {
          return <Esqueleto variante="cartao" />
        }
        if (contaConsulta.isError || contaConsulta.data === undefined) {
          return (
            <Estado
              tipo="erro"
              titulo="Não carregou o contato"
              descricao={descricaoDaFalha(contaConsulta.error)}
              acao="Tentar de novo"
              onAcao={() => void contaConsulta.refetch()}
            />
          )
        }
        const conta = contaConsulta.data
        const rascunhoTelefone = rascunhoDaParte(rascunhos, "telefone")
        return (
          <EditorDeTelefone
            escopo={escopo}
            conta={conta}
            valor={foneDigitado ?? telefoneDoCampo(conta)}
            publico={rascunhoTelefone?.publico ?? conta.telefonePublico}
            aoMudarFone={(valor) => setFoneDigitado(valor)}
            aoMudarRascunho={(rascunho) => atualizarRascunho("telefone", rascunho)}
            aoConcluir={concluirTelefone}
          />
        )
      }
      case "alcance": {
        if (semRedeNaConsulta(atendimentoConsulta)) {
          return <SemConexao tentar={() => void atendimentoConsulta.refetch()} />
        }
        if (atendimentoConsulta.isPending && atendimentoConsulta.data === undefined) {
          return <Esqueleto variante="cartao" />
        }
        if (atendimentoConsulta.isError || atendimentoConsulta.data === undefined) {
          return (
            <Estado
              tipo="erro"
              titulo="Não carregou o alcance"
              descricao={descricaoDaFalha(atendimentoConsulta.error)}
              acao="Tentar de novo"
              onAcao={() => void atendimentoConsulta.refetch()}
            />
          )
        }
        return (
          <EditorDeAlcance
            escopo={escopo}
            atendimento={atendimentoConsulta.data}
            rascunho={rascunhoDaParte(rascunhos, "alcance")}
            aoMudar={(rascunho) => atualizarRascunho("alcance", rascunho)}
            aoConcluir={(aviso) => concluirEFecharDaParte("alcance", aviso)}
          />
        )
      }
    }
  }

  const subtituloDaLista =
    progresso.feitos === progresso.total
      ? "Sua página está completa"
      : `Complete sua página: ${progresso.feitos} de ${progresso.total}`

  const etiquetaDoEstado = (
    <Etiqueta tom="primaria" icone="check_circle">
      Página criada
    </Etiqueta>
  )

  const listaComProgresso = (
    <div className="grid min-w-0 gap-6">
      {alcanceDesligado && <AvisoDeAlcance aoAbrir={() => abrir("alcance")} />}
      <section aria-label="Sua página" className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="text-corpo font-semibold">{subtituloDaLista}</p>
          {etiquetaDoEstado}
        </div>
        <Progresso
          valor={progresso.total === 0 ? 0 : (progresso.feitos / progresso.total) * 100}
          rotulo="Quanto da página está pronto"
        />
        {umaColuna && faltando !== undefined && (
          <Botao cheio iconeDireita="arrow_forward" onClick={() => abrir(faltando.id)}>
            {progresso.feitos === 0
              ? `Começar por ${faltando.nome.toLowerCase()}`
              : `Continuar por ${faltando.nome.toLowerCase()}`}
          </Botao>
        )}
        {umaColuna && (
          <Botao
            cheio
            variante={faltando === undefined ? "principal" : "tonal"}
            icone="visibility"
            onClick={abrirPrevia}
          >
            Ver como as famílias veem
          </Botao>
        )}
      </section>

      <HojeDoDono
        escopo={escopo}
        negocio={ficha}
        avisar={(texto) => {
          if (montado.current) avisar({ texto })
        }}
      />

      <section
        aria-label="Avisos para as famílias"
        className="overflow-hidden rounded-folha bg-card shadow-[inset_0_0_0_1px_var(--bv-linha)]"
      >
        <HojeNaoAtendo
          escopo={escopo}
          ficha={ficha}
          avisar={(texto) => {
            if (montado.current) avisar({ texto })
          }}
        />
        <div className="border-t border-linha">
          <ListaDePartes
            partes={partes.filter((parte) => !parte.progresso)}
            ficha={ficha}
            complemento={complemento}
            rascunhos={rascunhos}
            parteAberta={parteAberta}
            aoAbrir={abrir}
          />
        </div>
      </section>

      <section aria-label="Partes da página" className="grid gap-2">
        <ListaDePartes
          partes={partes.filter((parte) => parte.progresso)}
          ficha={ficha}
          complemento={complemento}
          rascunhos={rascunhos}
          parteAberta={parteAberta}
          aoAbrir={abrir}
        />
      </section>
    </div>
  )

  if (umaColuna) {
    if (previaAberta) {
      return (
        <div ref={raiz} className="-mx-4 min-w-0">
          <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pb-10">
            <CabecalhoDaParte
              titulo="Como as famílias veem"
              descricao="É assim que a sua página aparece."
              aoVoltar={setaDaTela}
              rotuloVoltar="Voltar para Meu negócio"
            >
              {previa.aindaNaoSalvo && (
                <p role="status" className="mt-2 text-corpo-p font-semibold text-aviso">
                  Ainda não salvo
                </p>
              )}
            </CabecalhoDaParte>
            {alcanceDesligado && <AvisoDeAlcance aoAbrir={() => abrir("alcance")} />}
            <div className="overflow-hidden rounded-folha bg-background shadow-[inset_0_0_0_1px_var(--bv-linha)]">
              <PreviaDaFicha
                negocio={previa.negocio}
                estadoDoContato={previa.estadoDoContato}
                aoFalharImagem={aoFalharImagem}
              />
            </div>
          </div>
        </div>
      )
    }
    if (parteAtual !== null) {
      return (
        <div ref={raiz} className="-mx-4 min-w-0">
          <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pb-10">
            <CabecalhoDaParte
              titulo={parteAtual.titulo}
              descricao={parteAtual.ajuda}
              aoVoltar={setaDaTela}
              rotuloVoltar="Voltar para Meu negócio"
              tituloRef={tituloEditor}
            />
            {renderizarEditor(parteAtual)}
          </div>
        </div>
      )
    }
    return (
      <div ref={raiz} className="-mx-4 min-w-0">
        <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pb-10">
          <CabecalhoDaParte
            titulo="Meu negócio"
            descricao="O que as famílias veem na sua página."
            aoVoltar={setaDaTela}
            rotuloVoltar="Voltar para Você"
          />
          {listaComProgresso}
        </div>
      </div>
    )
  }

  return (
    <div ref={raiz} className="h-full min-h-0">
      <ListaEDetalhe className="h-full min-h-0 gap-6 px-6 pt-4 pb-6">
        <section
          aria-label="Meu negócio"
          className={cn("flex h-full min-h-0 flex-none flex-col", classeDaLista(disposicao))}
        >
          <header className="flex flex-none items-start gap-2 pb-4">
            <BotaoIcone
              icone="arrow_back"
              rotulo={parteAtual !== null ? "Voltar para Meu negócio" : "Voltar para Você"}
              onClick={setaDaTela}
            />
            <div className="min-w-0 flex-1 pt-2">
              <h1
                ref={tituloEditor}
                tabIndex={parteAtual !== null ? -1 : undefined}
                className={cn(
                  "disp text-titulo-2 wrap-break-word",
                  parteAtual !== null && "outline-none",
                )}
              >
                {parteAtual !== null ? parteAtual.titulo : "Meu negócio"}
              </h1>
              {parteAtual !== null ? (
                <p className="mt-1 text-corpo-p text-muted-foreground wrap-break-word">
                  {parteAtual.ajuda}
                </p>
              ) : (
                <>
                  <p className="text-corpo-p text-muted-foreground">{subtituloDaLista}</p>
                  <Progresso
                    className="mt-2"
                    valor={progresso.total === 0 ? 0 : (progresso.feitos / progresso.total) * 100}
                    rotulo="Quanto da página está pronto"
                  />
                </>
              )}
            </div>
          </header>
          <div
            ref={rolagemLista.ref}
            data-lista=""
            data-rolagem-lista=""
            onScroll={rolagemLista.onScroll}
            className="min-h-0 flex-1 overflow-y-auto pb-4"
          >
            {parteAtual !== null ? (
              <div data-detalhe="">{renderizarEditor(parteAtual)}</div>
            ) : (
              listaComProgresso
            )}
          </div>
        </section>

        <Painel
          aria-label="Como as famílias veem"
          className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-secondary"
        >
          <div className="flex min-h-14 flex-none items-center justify-between gap-2 px-6">
            <p className="text-corpo font-semibold">Como as famílias veem</p>
            {previa.aindaNaoSalvo && (
              <p role="status" className="text-corpo-p font-semibold text-aviso">
                Ainda não salvo
              </p>
            )}
          </div>
          {alcanceDesligado && (
            <div className="px-3 pb-2">
              <AvisoDeAlcance aoAbrir={() => abrir("alcance")} />
            </div>
          )}
          <div className="mx-3 mb-3 min-h-0 flex-1 overflow-hidden rounded-folha bg-background">
            <section
              ref={rolagemPrevia.ref}
              data-rolagem-previa=""
              onScroll={rolagemPrevia.onScroll}
              // biome-ignore lint/a11y/noNoninteractiveTabindex: região rolável precisa ser alcançável pelo teclado (axe scrollable-region-focusable)
              tabIndex={0}
              aria-label="Prévia da página do negócio"
              className="h-full overflow-y-auto overscroll-contain"
            >
              <PreviaDaFicha
                negocio={previa.negocio}
                estadoDoContato={previa.estadoDoContato}
                aoFalharImagem={aoFalharImagem}
              />
            </section>
          </div>
        </Painel>
      </ListaEDetalhe>
    </div>
  )
}
