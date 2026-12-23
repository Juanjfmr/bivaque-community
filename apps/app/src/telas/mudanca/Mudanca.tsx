import { Capacitor } from "@capacitor/core"
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import {
  AreaDeTexto,
  Botao,
  BotaoIcone,
  Checkbox,
  classeDaLista,
  Esqueleto,
  Folha,
  FolhaCabecalho,
  Icon,
  Lado,
  LinhaAjuste,
  Lista,
  ListaEDetalhe,
  Painel,
  Progresso,
  useAvisos,
  useDisposicao,
  useRolagemGuardada,
  useTeclado,
  Vazio,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import {
  FASES,
  NOMES_MES,
  PASSOS,
  type PassoDaMudanca,
  TEXTOS_DA_MUDANCA,
} from "@/src/mudanca/conteudo"
import { type AcaoDoPasso, acaoAoEscolherPasso } from "@/src/mudanca/navegacao"
import {
  ajustarEscolhaAoAno,
  dataPorExtenso,
  datasDaAgenda,
  diasParaMudanca,
  escolhaDeMesValida,
  fmtMudanca,
  formatarMes,
  gerarIcs,
  janelaDeMeses,
  mesPermitido,
  passosAtivos,
  quandoPasso,
  textoDaAgenda,
  tituloDaMudanca,
  tituloDosDias,
} from "@/src/mudanca/regras"
import { usePlanoDaMudanca } from "@/src/mudanca/usePlano"
import { consumirFocoNaLinhaPorSeta, limparLinhaPorSeta } from "@/src/navegacao/teclado"
import { escopoDaConta } from "@/src/sessao/cache"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { useBairroDaConta } from "@/src/voce/consulta"
import { ConteudoDoPasso, DetalheDoPasso } from "./DetalheDoPasso"
import { SeletorDeMes } from "./SeletorDeMes"

function Carregando() {
  return (
    <div
      className="mx-auto grid w-full max-w-2xl gap-4 px-4 pt-6"
      role="status"
      aria-label={TEXTOS_DA_MUDANCA.carregando}
    >
      <Esqueleto variante="titulo" />
      <Esqueleto variante="linha" />
      <Esqueleto variante="cartao" />
    </div>
  )
}

/**
 * Minha Mudança (`/mudanca`, F12): a lista nacional de chegada, com o mês
 * previsto, passos por fase e o que resolve cada passo.
 *
 * Celular: uma tela que rola, um passo aberto por vez. Computador: a lista
 * numa coluna e o passo aberto ao lado, com o aberto em `?passo=`, setas e Esc.
 * O estado mora no servidor e acompanha a pessoa nos dois aparelhos.
 */
export function Mudanca() {
  const navegar = useNavigate() as unknown as (opcoes: {
    href: string
    replace?: boolean
    state?: (anterior: unknown) => Record<string, unknown>
  }) => unknown
  const router = useRouter()
  const localizacao = useLocation()
  const avisar = useAvisos()
  const disposicao = useDisposicao()
  const emColuna = !disposicao.umaColuna
  const escopo = escopoDaConta()
  const plano = usePlanoDaMudanca()
  const dadosDaConta = useBairroDaConta()
  const raizRef = useRef<HTMLDivElement>(null)

  const [mesAberto, setMesAberto] = useState(false)
  const [anoMes, setAnoMes] = useState(() => new Date().getFullYear())
  const [mesEscolhido, setMesEscolhido] = useState<number | null>(null)
  const [agendaAberta, setAgendaAberta] = useState(false)
  const [copiaFalhou, setCopiaFalhou] = useState(false)
  const [dispensadosAbertos, setDispensadosAbertos] = useState(false)
  const [abertoCelular, setAbertoCelular] = useState<string | null>(null)

  const estado = plano.estado
  const passos = estado === null ? [] : passosAtivos(estado.dispensados)
  const passoNaUrl = new URLSearchParams(localizacao.searchStr).get("passo") ?? ""
  const atual = emColuna ? (passos.find((passo) => passo.id === passoNaUrl) ?? null) : null
  const atualId = atual?.id ?? ""
  const feitos =
    estado === null ? 0 : passos.filter((passo) => estado.feitos.includes(passo.id)).length
  const faltam = estado === null ? null : diasParaMudanca(estado.mes)
  const cidade = dadosDaConta.data?.cidade ?? ""
  const bairro = dadosDaConta.data?.bairro ?? null
  const titulo = tituloDaMudanca(cidade)
  const nativo = Capacitor.isNativePlatform()
  const rolagemLista = useRolagemGuardada("mudanca:lista", localizacao.pathname)

  const podeVoltar = router.history.canGoBack === undefined || router.history.canGoBack()

  const executarAcao = (acao: AcaoDoPasso) => {
    if (acao.tipo === "voltar") {
      router.history.back()
      return
    }
    void navegar({
      href: acao.href,
      ...(acao.replace ? { replace: true } : {}),
      ...(acao.dentroDaMudanca
        ? {
            state: (anterior: unknown) => Object.assign({}, anterior, { dentroDaMudanca: true }),
          }
        : {}),
    })
  }

  const abrirPasso = (id: string, pelaSeta = false) => {
    if (!pelaSeta) limparLinhaPorSeta()
    executarAcao(acaoAoEscolherPasso(id, passoNaUrl, localizacao.state, podeVoltar))
  }

  const voltar = () => {
    if (emColuna && passoNaUrl !== "") {
      abrirPasso("")
      return
    }
    if (podeVoltar) router.history.back()
    else void navegar({ href: "/" })
  }

  useTeclado(
    emColuna ? passos.map((passo) => passo.id) : [],
    atualId,
    (id, pelaSeta) => abrirPasso(id, pelaSeta),
    emColuna && atual !== null ? () => abrirPasso("") : undefined,
    emColuna,
  )

  useEffect(() => {
    if (!emColuna || atualId === "") return
    const linha = raizRef.current?.querySelector<HTMLElement>(`[data-linha="${atualId}"] button`)
    if (linha === null || linha === undefined) return
    if (!consumirFocoNaLinhaPorSeta(atualId)) return
    linha.scrollIntoView({ block: "nearest" })
    linha.focus({ preventScroll: true })
  }, [emColuna, atualId])

  if (plano.carregando || (dadosDaConta.isPending && dadosDaConta.data === undefined)) {
    return <Carregando />
  }
  if (plano.erroDaLeitura !== null) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-6">
        <ErroDeLeitura erro={plano.erroDaLeitura} tentar={plano.tentarDeNovo} />
      </div>
    )
  }
  if (dadosDaConta.isError && dadosDaConta.data === undefined) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-6">
        <ErroDeLeitura erro={dadosDaConta.error} tentar={() => void dadosDaConta.refetch()} />
      </div>
    )
  }
  if (estado === null) return <Carregando />

  const dispensadosDaLista = PASSOS.filter((passo) => estado.dispensados.includes(passo.id))
  const datas = datasDaAgenda(passos, estado.mes)
  const textoAgenda = textoDaAgenda(titulo, passos, estado.mes)
  const janela = janelaDeMeses()
  const feito = (id: string) => estado.feitos.includes(id)
  const quando = (passo: PassoDaMudanca) => quandoPasso(passo, faltam)

  const dispensar = (passo: PassoDaMudanca) => {
    const eraFeito = feito(passo.id)
    plano.mudarPasso(passo.id, "dispensado")
    avisar({
      texto: TEXTOS_DA_MUDANCA.passoDispensado,
      desfazer: () => plano.mudarPasso(passo.id, eraFeito ? "feito" : "a-fazer"),
    })
  }

  const alternarFeito = (passo: PassoDaMudanca) => {
    const marcando = !feito(passo.id)
    plano.mudarPasso(passo.id, marcando ? "feito" : "a-fazer")
    if (marcando && passos.every((outro) => outro.id === passo.id || feito(outro.id))) {
      avisar({
        texto: `${TEXTOS_DA_MUDANCA.listaConcluida}. ${TEXTOS_DA_MUDANCA.listaConcluidaDetalhe}`,
      })
    }
  }

  const abrirMes = () => {
    const achado = estado.mes === null ? null : /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(estado.mes)
    if (achado !== null) {
      setAnoMes(Number(achado[2]))
      setMesEscolhido(Number(achado[1]) - 1)
    } else {
      setAnoMes(new Date().getFullYear())
      setMesEscolhido(null)
    }
    setMesAberto(true)
  }

  const salvarMesEscolhido = () => {
    if (mesEscolhido === null || !escolhaDeMesValida(anoMes, mesEscolhido)) return
    const mes = formatarMes(anoMes, mesEscolhido)
    setMesAberto(false)
    plano.mudarMes(mes, () => avisar({ texto: TEXTOS_DA_MUDANCA.mesSalvo }))
  }

  const tirarData = () => {
    setMesAberto(false)
    setAgendaAberta(false)
    plano.mudarMes(null, () => avisar({ texto: TEXTOS_DA_MUDANCA.dataRemovida }))
  }

  const baixarAgenda = () => {
    try {
      const arquivo = new Blob([gerarIcs({ titulo, passos, mes: estado.mes })], {
        type: "text/calendar;charset=utf-8",
      })
      const url = URL.createObjectURL(arquivo)
      const link = document.createElement("a")
      link.href = url
      link.download = "bivaque-mudanca.ics"
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      avisar({ texto: TEXTOS_DA_MUDANCA.agendaBaixada })
    } catch {
      avisar({ texto: TEXTOS_DA_MUDANCA.agendaNaoBaixou, tipo: "erro" })
    }
  }

  const copiarDatas = async () => {
    try {
      if (typeof navigator === "undefined" || navigator.clipboard === undefined) {
        throw new Error("sem-area-de-transferencia")
      }
      await navigator.clipboard.writeText(textoAgenda)
      setCopiaFalhou(false)
      avisar({ texto: TEXTOS_DA_MUDANCA.datasCopiadas })
    } catch {
      setCopiaFalhou(true)
      avisar({ texto: TEXTOS_DA_MUDANCA.copiarFalhou, tipo: "erro" })
    }
  }

  const alternarAbertoCelular = (id: string) => {
    setAbertoCelular((atualAberto) => (atualAberto === id ? null : id))
  }

  const agenda =
    agendaAberta && estado.mes !== null ? (
      <section
        id="agenda-da-mudanca"
        aria-label="Datas da mudança"
        className="mt-1 grid gap-3 rounded-folha bg-card p-3 shadow-[inset_0_0_0_1px_var(--bv-linha)]"
      >
        {datas.length === 0 ? (
          <p className="text-corpo-p text-muted-foreground">{TEXTOS_DA_MUDANCA.semDatasNaAgenda}</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {!nativo && (
                <Botao icone="download" onClick={baixarAgenda}>
                  {TEXTOS_DA_MUDANCA.baixarAgenda}
                </Botao>
              )}
              <Botao variante="tonal" icone="content_copy" onClick={() => void copiarDatas()}>
                {TEXTOS_DA_MUDANCA.copiarDatas}
              </Botao>
            </div>
            <ul className="grid gap-2">
              {datas.map(({ passo, data }) => (
                <li key={passo.id}>
                  <b className="block text-corpo-p leading-5 font-semibold">
                    {dataPorExtenso(data)}
                  </b>
                  <span className="block text-corpo-p leading-5 text-muted-foreground">
                    {passo.titulo}
                  </span>
                </li>
              ))}
            </ul>
            {copiaFalhou && (
              <AreaDeTexto
                id="datas-para-copiar"
                aria-label="Datas da mudança para copiar"
                value={textoAgenda}
                readOnly
                rows={6}
              />
            )}
          </>
        )}
      </section>
    ) : null

  const cabecalho = (
    <header className="grid gap-3">
      <div className="flex items-center gap-2">
        <BotaoIcone icone="arrow_back" rotulo={TEXTOS_DA_MUDANCA.voltar} onClick={voltar} />
        <p className="min-w-0 flex-1 text-corpo text-muted-foreground wrap-break-word">{titulo}</p>
      </div>
      <div className="grid gap-2 px-1">
        <h1 className="disp text-balance text-display leading-10 font-extrabold">
          {tituloDosDias(faltam)}
        </h1>
        <Progresso
          valor={passos.length === 0 ? 0 : (feitos / passos.length) * 100}
          rotulo="Passos da mudança concluídos"
        />
        <p className="num text-corpo-p leading-5 text-muted-foreground">
          {`${feitos} de ${passos.length} feitos${
            estado.mes === null ? "" : `, chegada em ${fmtMudanca(estado.mes)}`
          }`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Botao
            variante={estado.mes === null ? "principal" : "tonal"}
            icone="edit"
            onClick={abrirMes}
          >
            {estado.mes === null ? TEXTOS_DA_MUDANCA.informarMes : TEXTOS_DA_MUDANCA.mudarMes}
          </Botao>
          <Botao
            variante="tonal"
            icone="event"
            onClick={() => {
              if (estado.mes === null) {
                abrirMes()
                return
              }
              if (!agendaAberta) setCopiaFalhou(false)
              setAgendaAberta((valor) => !valor)
            }}
            aria-expanded={agendaAberta && estado.mes !== null}
            aria-controls={agendaAberta && estado.mes !== null ? "agenda-da-mudanca" : undefined}
          >
            {TEXTOS_DA_MUDANCA.porNaAgenda}
          </Botao>
        </div>
        {dispensadosDaLista.length > 0 && (
          <div>
            <Botao
              variante="texto"
              tamanho="p"
              icone="undo"
              onClick={() => setDispensadosAbertos(true)}
            >
              {`${TEXTOS_DA_MUDANCA.verDispensados} (${dispensadosDaLista.length})`}
            </Botao>
          </div>
        )}
        {agenda}
      </div>
    </header>
  )

  const semPassos = (
    <Vazio
      icone="local_shipping"
      titulo={TEXTOS_DA_MUDANCA.nenhumPassoAtivo}
      texto={TEXTOS_DA_MUDANCA.nenhumPassoAtivoTexto}
      {...(dispensadosDaLista.length > 0
        ? {
            acao: TEXTOS_DA_MUDANCA.verDispensados,
            onAcao: () => setDispensadosAbertos(true),
          }
        : {})}
    />
  )

  const folhas = (
    <>
      <Folha aberta={mesAberto} onFechar={() => setMesAberto(false)} noComputador="centro">
        <FolhaCabecalho
          titulo={TEXTOS_DA_MUDANCA.tituloMes}
          descricao={TEXTOS_DA_MUDANCA.descricaoMes}
        />
        <div className="grid gap-3 overflow-y-auto pb-4">
          <SeletorDeMes
            ano={anoMes}
            mes={mesEscolhido}
            onAno={(novoAno) => {
              setAnoMes(novoAno)
              setMesEscolhido((atual) => ajustarEscolhaAoAno(novoAno, atual))
            }}
            onMes={setMesEscolhido}
            minAno={janela.minAno}
            maxAno={janela.maxAno}
            permitido={(ano, indice) => mesPermitido(ano, indice)}
          />
          <div className="grid gap-1 px-4 pt-2">
            <Botao
              cheio
              disabled={!escolhaDeMesValida(anoMes, mesEscolhido)}
              onClick={salvarMesEscolhido}
            >
              {escolhaDeMesValida(anoMes, mesEscolhido) && mesEscolhido !== null
                ? `Salvar ${NOMES_MES[mesEscolhido]} de ${anoMes}`
                : TEXTOS_DA_MUDANCA.escolhaMes}
            </Botao>
            {estado.mes !== null && (
              <Botao variante="texto" cheio onClick={tirarData}>
                {TEXTOS_DA_MUDANCA.tirarData}
              </Botao>
            )}
          </div>
        </div>
      </Folha>
      <Folha
        aberta={dispensadosAbertos}
        onFechar={() => setDispensadosAbertos(false)}
        noComputador="centro"
      >
        <FolhaCabecalho
          titulo={TEXTOS_DA_MUDANCA.passosDispensados}
          descricao={TEXTOS_DA_MUDANCA.passosDispensadosDescricao}
        />
        <div className="overflow-y-auto px-4 pb-4">
          {dispensadosDaLista.length === 0 ? (
            <p className="text-corpo text-muted-foreground">{TEXTOS_DA_MUDANCA.semDispensados}</p>
          ) : (
            <Lista variante="linhas" className="mx-0">
              {dispensadosDaLista.map((passo) => (
                <LinhaAjuste
                  key={passo.id}
                  icone="undo"
                  titulo={passo.titulo}
                  desc={TEXTOS_DA_MUDANCA.restaurar}
                  onClick={() => plano.mudarPasso(passo.id, "a-fazer")}
                />
              ))}
            </Lista>
          )}
        </div>
      </Folha>
    </>
  )

  if (!emColuna) {
    return (
      <div ref={raizRef} className="-mx-4 min-w-0">
        <div className="px-4 pt-2 pb-3">{cabecalho}</div>
        {passos.length === 0 ? (
          <div className="px-4">{semPassos}</div>
        ) : (
          <div className="grid gap-2 pb-6">
            {FASES.map((fase) => {
              const daFase = passos.filter((passo) => fase.pertence(passo.dias))
              if (daFase.length === 0) return null
              return (
                <section key={fase.titulo} aria-label={fase.titulo} className="px-4 pt-2">
                  <h2 className="disp pb-1 text-titulo-3 leading-7 font-semibold">{fase.titulo}</h2>
                  <div className="divide-y divide-linha rounded-folha bg-card px-2">
                    {daFase.map((passo) => {
                      const marcado = feito(passo.id)
                      const aberto = abertoCelular === passo.id
                      const textoQuando = quando(passo)
                      const descricao = marcado
                        ? TEXTOS_DA_MUDANCA.feito
                        : aberto
                          ? undefined
                          : textoQuando
                      return (
                        <div key={passo.id} className="py-1">
                          <div className="flex items-center gap-1">
                            <Checkbox
                              checked={marcado}
                              aria-label={passo.titulo}
                              onCheckedChange={() => alternarFeito(passo)}
                            />
                            <LinhaAjuste
                              icone={marcado ? "check_circle" : "radio_button_unchecked"}
                              titulo={passo.titulo}
                              {...(descricao !== undefined ? { desc: descricao } : {})}
                              atual={aberto}
                              onClick={() => alternarAbertoCelular(passo.id)}
                              className="min-w-0 flex-1 px-2"
                              direita={
                                <Icon
                                  name="expand_more"
                                  className={cn(
                                    "text-muted-foreground transition-transform",
                                    aberto && "rotate-180",
                                  )}
                                />
                              }
                            />
                          </div>
                          {aberto && (
                            <div className="px-3 pb-3">
                              <ConteudoDoPasso
                                passo={passo}
                                feito={marcado}
                                quando={textoQuando}
                                bairro={bairro}
                                escopo={escopo}
                                aoDispensar={() => dispensar(passo)}
                              />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>
        )}
        {folhas}
      </div>
    )
  }

  return (
    <div ref={raizRef} className="h-full min-h-0">
      <ListaEDetalhe className="h-full min-h-0 gap-6 px-6 pt-4 pb-6">
        <aside
          aria-label="Passos da mudança"
          className={cn("flex h-full min-h-0 flex-none flex-col", classeDaLista(disposicao))}
        >
          <div className="flex-none px-2 pb-3">{cabecalho}</div>
          <div
            ref={rolagemLista.ref}
            data-lista=""
            data-rolagem-lista=""
            onScroll={rolagemLista.onScroll}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {passos.length === 0
              ? semPassos
              : FASES.map((fase) => {
                  const daFase = passos.filter((passo) => fase.pertence(passo.dias))
                  if (daFase.length === 0) return null
                  return (
                    <section key={fase.titulo} aria-label={fase.titulo} className="pb-4">
                      <h2 className="px-2 py-1 text-corpo font-semibold">{fase.titulo}</h2>
                      <div className="divide-y divide-linha">
                        {daFase.map((passo) => {
                          const marcado = feito(passo.id)
                          const aberto = atualId === passo.id
                          const textoQuando = quando(passo)
                          return (
                            <div
                              key={passo.id}
                              data-linha={passo.id}
                              className={cn(
                                "flex scroll-m-2 items-center gap-1 rounded-grande pr-1",
                                aberto && "bg-ceu",
                              )}
                            >
                              <Checkbox
                                checked={marcado}
                                aria-label={passo.titulo}
                                onCheckedChange={() => alternarFeito(passo)}
                              />
                              <LinhaAjuste
                                icone={marcado ? "check_circle" : "radio_button_unchecked"}
                                titulo={passo.titulo}
                                desc={marcado ? TEXTOS_DA_MUDANCA.feito : textoQuando}
                                atual={aberto}
                                onClick={() => abrirPasso(passo.id)}
                                className="min-w-0 flex-1 px-2"
                              />
                            </div>
                          )
                        })}
                      </div>
                    </section>
                  )
                })}
          </div>
        </aside>
        <Lado
          aberto={atual !== null}
          voltar={atual !== null ? () => abrirPasso("") : undefined}
          fechar="Fechar"
          className="min-w-0"
        >
          <Painel className="flex h-full min-h-0 flex-1 flex-col bg-card">
            {atual === null ? (
              <Vazio
                icone="local_shipping"
                titulo={TEXTOS_DA_MUDANCA.escolhaUmPasso}
                texto={TEXTOS_DA_MUDANCA.escolhaUmPassoTexto}
              />
            ) : (
              <DetalheDoPasso
                passo={atual}
                feito={feito(atual.id)}
                quando={quando(atual)}
                bairro={bairro}
                escopo={escopo}
                aoDispensar={() => dispensar(atual)}
              />
            )}
          </Painel>
        </Lado>
      </ListaEDetalhe>
      {folhas}
    </div>
  )
}
