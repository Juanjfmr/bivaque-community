import { useQueries, useQueryClient } from "@tanstack/react-query"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { lazy, Suspense, useEffect, useState } from "react"
import { indicarNegocio, lerIndicacoes, retirarIndicacao } from "@/lib/dados/indicacoes"
import type { ResumoDoNegocio } from "@/lib/dados/negocios"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import {
  ArteNome,
  BarraAcao,
  Botao,
  BotaoIcone,
  CampoBuscaBotao,
  Carimbo,
  CartaoIndicar,
  contar,
  type DirecaoDoCartao,
  Esqueleto,
  Etiqueta,
  Icon,
  NumeroAnimado,
  SeloB,
  useAvisos,
  useDisposicao,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { formaDaCategoria, iconeDaCategoria } from "@/src/inicio/categorias"
import { estaDigitando, estaOcupado } from "@/src/navegacao/atalhos"
import { useNegocios } from "@/src/negocios/consulta"
import { mensagemDaFalha } from "@/src/negocios/falha"
import { invalidarDepoisDeEscrever, totalDeFamilias } from "@/src/negocios/indicacoes"
import { destinoDaSugestao, estadoComOrigemDaSugestao } from "@/src/negocios/navegacao"
import { candidatosParaIndicar, MAXIMO_NA_PILHA } from "@/src/negocios/para-indicar"
import { escopoDaConta } from "@/src/sessao/cache"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { useMinhasIndicacoes } from "@/src/voce/consulta"

const FolhaEscolherNegocio = lazy(() =>
  import("@/src/telas/comunidade/FolhaEscolherNegocio").then((modulo) => ({
    default: modulo.FolhaEscolherNegocio,
  })),
)

type Saindo = Readonly<{ negocio: ResumoDoNegocio; direcao: DirecaoDoCartao }>

const semId = (ids: ReadonlySet<string>, id: string) =>
  new Set([...ids].filter((atual) => atual !== id))

function Fim({ total, voltar }: { total: number; voltar: () => void }) {
  return (
    <div className="flex min-h-72 flex-1 flex-col items-center justify-center rounded-folha bg-card p-6 text-center">
      {total > 0 ? (
        <Carimbo batida={total} tamanho={104} />
      ) : (
        <span className="grid size-26 place-items-center rounded-pilula bg-secondary text-primary">
          <Icon name="storefront" className="text-display" />
        </span>
      )}
      <h3 className="disp mt-6 text-titulo-2">
        {total > 0
          ? `Você indicou ${contar(total, "negócio", "negócios")}`
          : "Nenhum negócio indicado agora"}
      </h3>
      <p className="mt-1 text-corpo text-muted-foreground">
        {total > 0
          ? "Obrigado por ajudar outras famílias. As indicações já aparecem nos negócios."
          : "Quando usar algum negócio, indique pela página dele ou volte aqui."}
      </p>
      <Botao className="mt-6" onClick={voltar}>
        Voltar
      </Botao>
    </div>
  )
}

/** A fila é fixa nesta visita: ler a lista de novo não embaralha os cartões. */
function Pilha({
  fila,
  aoMudarTotal,
  voltar,
}: {
  fila: readonly ResumoDoNegocio[]
  aoMudarTotal: (total: number) => void
  voltar: () => void
}) {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const avisar = useAvisos()
  const [indicados, setIndicados] = useState<ReadonlySet<string>>(new Set())
  // "Não usei" fica só nesta tela: ninguém fica sabendo, nem o servidor.
  const [pulados, setPulados] = useState<ReadonlySet<string>>(new Set())
  // Quem é da família e o dono não indicam: o servidor diz antes de o cartão aparecer.
  const [fora, setFora] = useState<ReadonlySet<string>>(new Set())
  const [saindo, setSaindo] = useState<readonly Saindo[]>([])

  const abertos = fila.filter(({ id }) => !indicados.has(id) && !pulados.has(id) && !fora.has(id))
  const proximos = indicados.size + pulados.size >= MAXIMO_NA_PILHA ? [] : abertos.slice(0, 3)
  const situacoes = useQueries({
    queries: proximos.map(({ id }) => ({
      queryKey: ["negocios", escopo, "pode-indicar", id],
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        (await lerIndicacoes(id, { signal })).podeIndicar,
      retry: false,
      staleTime: 5 * 60_000,
    })),
  })
  // Sem resposta, o cartão aparece: quem decide na hora de indicar é o servidor.
  const recusados = proximos.filter((_, i) => situacoes[i]?.data === false).map(({ id }) => id)
  const chaveDosRecusados = recusados.join()
  useEffect(() => {
    if (chaveDosRecusados !== "")
      setFora((ids) => new Set([...ids, ...chaveDosRecusados.split(",")]))
  }, [chaveDosRecusados])
  const atual = proximos[0]
  const conferindo =
    atual !== undefined && (situacoes[0]?.isPending === true || situacoes[0]?.data === false)

  const total = indicados.size
  useEffect(() => aoMudarTotal(total), [total, aoMudarTotal])

  const indicar = async ({ id, nome }: ResumoDoNegocio) => {
    setIndicados((ids) => new Set([...ids, id]))
    try {
      await indicarNegocio(id)
      invalidarDepoisDeEscrever(cliente, escopo, id)
      avisar({ texto: `Você indicou ${nome}.`, desfazer: () => void desfazer(id) })
    } catch (falha) {
      setIndicados((ids) => semId(ids, id))
      avisar({ texto: mensagemDaFalha(falha, "indicacao"), tipo: "erro" })
    }
  }
  const desfazer = async (id: string) => {
    try {
      await retirarIndicacao(id)
      invalidarDepoisDeEscrever(cliente, escopo, id)
      setIndicados((ids) => semId(ids, id))
      avisar({ texto: "Indicação retirada." })
    } catch (falha) {
      avisar({ texto: mensagemDaFalha(falha, "indicacao"), tipo: "erro" })
    }
  }
  const decidir = (direcao: DirecaoDoCartao) => {
    if (atual === undefined || conferindo) return
    setSaindo((lista) => [
      ...lista.filter((item) => item.negocio.id !== atual.id),
      { negocio: atual, direcao },
    ])
    if (direcao === "indicar") void indicar(atual)
    else setPulados((ids) => new Set([...ids, atual.id]))
  }

  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.repeat || estaDigitando(evento.target) || estaOcupado(document)) return
      if (evento.key === "ArrowRight") decidir("indicar")
      if (evento.key === "ArrowLeft") decidir("pular")
    }
    window.addEventListener("keydown", aoTeclar)
    return () => window.removeEventListener("keydown", aoTeclar)
  })

  const cartao = (
    negocio: ResumoDoNegocio,
    profundidade: 0 | 1 | 2,
    saida: DirecaoDoCartao | null,
  ) => (
    <CartaoIndicar
      key={negocio.id}
      nome={negocio.nome}
      detalhe={negocio.categoriaNome}
      indicacoes={totalDeFamilias(negocio.indicacoes) ?? "Ainda sem indicações"}
      {...(negocio.foto === undefined ? {} : { foto: negocio.foto })}
      semFoto={
        <ArteNome
          id={negocio.id}
          nome={negocio.nome}
          forma={formaDaCategoria(negocio.categoria)}
          icone={iconeDaCategoria(negocio.categoria)}
          className="absolute inset-0"
        />
      }
      profundidade={profundidade}
      saida={saida}
      aoDecidir={decidir}
      aoSair={() => setSaindo((lista) => lista.filter((item) => item.negocio.id !== negocio.id))}
      aoAbrir={() => {
        const caminho = caminhoComParametros("negocio", { id: negocio.id })
        if (caminho !== null) void navegar({ href: caminho })
      }}
    />
  )

  if (atual === undefined && saindo.length === 0) return <Fim total={total} voltar={voltar} />
  return (
    <>
      {/* a altura mora fora do fieldset: dentro dele, quem é absoluto não a herda da coluna */}
      <div className="relative mb-8 min-h-72 flex-1">
        <fieldset
          aria-label="Cartões para indicar"
          className="absolute inset-0 m-0 min-w-0 border-0 p-0"
        >
          {conferindo && saindo.length === 0 ? (
            <Esqueleto variante="cartao" className="absolute inset-0" />
          ) : (
            proximos
              .filter(({ id }) => !saindo.some((item) => item.negocio.id === id))
              .map((negocio, i) => cartao(negocio, Math.min(i, 2) as 0 | 1 | 2, null))
          )}
          {saindo.map(({ negocio, direcao }) => cartao(negocio, 0, direcao))}
        </fieldset>
      </div>
      <BarraAcao rotulo="Já usou este negócio?">
        <Botao
          variante="contorno"
          tamanho="g"
          icone="close"
          className="grow px-3"
          disabled={atual === undefined || conferindo}
          onClick={() => decidir("pular")}
        >
          Não usei
        </Botao>
        <Botao
          tamanho="g"
          className="grow px-3"
          disabled={atual === undefined || conferindo}
          onClick={() => decidir("indicar")}
        >
          <SeloB className="size-6" />
          Já usei, indico
        </Botao>
      </BarraAcao>
    </>
  )
}

/** `/indicar` (F07): indicar em cartões os negócios que a família pode já ter usado. */
export function Indicar() {
  const navegar = useNavigate()
  const router = useRouter()
  const { umaColuna } = useDisposicao()
  const negocios = useNegocios(null)
  const minhas = useMinhasIndicacoes()
  const [total, setTotal] = useState(0)
  const [fila, setFila] = useState<readonly ResumoDoNegocio[] | null>(null)
  const [procurando, setProcurando] = useState<"nunca" | "aberta" | "fechada">("nunca")

  const lidos = negocios.data?.pages[0]?.negocios
  const jaIndicados = minhas.data
  // A lista velha traria de volta quem acabou de ser indicado.
  const relendo = minhas.isFetching
  useEffect(() => {
    if (fila !== null || lidos === undefined || jaIndicados === undefined || relendo) return
    setFila(candidatosParaIndicar(lidos, new Set(jaIndicados.map((item) => item.negocioId))))
  }, [fila, lidos, jaIndicados, relendo])

  const voltar = () => {
    if (router.history.canGoBack()) router.history.back()
    else void navegar({ href: "/negocios" })
  }
  const sugerir = () => {
    const destino = destinoDaSugestao()
    if (destino !== null) void navegar({ to: destino, state: estadoComOrigemDaSugestao })
  }
  const erro = fila === null ? (negocios.error ?? minhas.error) : null

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-xl min-w-0 flex-col gap-4",
        /* o cartão ocupa o que sobra da tela; as contas são as folgas da moldura das abas */
        umaColuna
          ? "-mt-4 min-h-[calc(100dvh-1.5rem-var(--bv-altura-barra,5rem))]"
          : "min-h-[calc(100dvh-4rem)]",
      )}
    >
      <header className="flex items-center gap-1">
        <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={voltar} />
        <h1 className="disp min-w-0 flex-1 text-titulo-2 wrap-break-word">Indicar negócios</h1>
        <Etiqueta tom="primaria">
          <SeloB forma="sol" className="size-6" />
          <NumeroAnimado valor={total} />
          <span className="sr-only" aria-live="polite">
            {contar(total, "negócio indicado agora", "negócios indicados agora")}
          </span>
        </Etiqueta>
      </header>
      <div>
        <h2 className="disp text-titulo-1">Já usou algum destes?</h2>
        <p className="mt-1 text-corpo text-muted-foreground motion-reduce:hidden">
          Deslize para a direita para indicar ou para a esquerda para pular.
        </p>
        <p className="mt-1 hidden text-corpo text-muted-foreground motion-reduce:block">
          Use os botões para indicar ou passar ao próximo negócio.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <CampoBuscaBotao
          texto="Procurar pelo nome"
          rotulo="abrir a lista de negócios"
          className="flex-[1_1_12rem] w-auto"
          onClick={() => setProcurando("aberta")}
        />
        <Botao variante="tonal" icone="add_business" onClick={sugerir}>
          Novo
        </Botao>
      </div>
      {fila !== null ? (
        <Pilha fila={fila} aoMudarTotal={setTotal} voltar={voltar} />
      ) : erro !== null ? (
        <ErroDeLeitura
          erro={erro}
          tentar={() => void Promise.all([negocios.refetch(), minhas.refetch()])}
        />
      ) : (
        <div role="status" aria-label="Carregando" className="flex min-h-72 flex-1 flex-col">
          <Esqueleto variante="cartao" className="flex-1" />
        </div>
      )}
      {procurando !== "nunca" && (
        <Suspense>
          <FolhaEscolherNegocio
            aberta={procurando === "aberta"}
            onFechar={() => setProcurando("fechada")}
            titulo="Procure pelo nome e indique na página do negócio."
            texto=""
            aoEscolher={({ id }) => {
              const caminho = caminhoComParametros("negocio", { id })
              if (caminho !== null) void navegar({ href: caminho })
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
