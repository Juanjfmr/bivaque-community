import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { rotuloDaSituacao, rotuloDoPreco } from "@/src/desapegos/anuncio"
import {
  AreaToque,
  Botao,
  contar,
  Esqueleto,
  FotoDesapego,
  Icon,
  LinhaAjuste,
  Lista,
  type NomeIcone,
  Trilho,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { useGuiaSalvosDaConta } from "@/src/guia/consulta"
import { irParaPerguntar } from "@/src/perguntas/navegacao"
import {
  type AbaDasContribuicoes,
  caminhoDasContribuicoes,
} from "@/src/voce/abas-das-contribuicoes"
import {
  desapegosDosMeus,
  desapegosSalvosDaConta,
  negociosSalvosDaConta,
  perguntasDasMinhas,
  useDesapegosSalvosDaConta,
  useMeusDesapegos,
  useMinhasIndicacoes,
  useMinhasPerguntas,
  useNegociosSalvosDaConta,
  usePerguntasSalvasDaConta,
} from "@/src/voce/consulta"
import { telaDaLeitura } from "@/src/voce/falha"
import { CartaoDoDesapegoSalvo, CartaoDoNegocioSalvo } from "./CartoesDosSalvos"
import { AvisoDeReleitura } from "./Estados"

const TITULO = "disp min-w-0 text-titulo-3"
const NO_RESUMO = 3
const NO_TRILHO = 12

type ItemPublicado = Readonly<{
  id: string
  em: number
  titulo: string
  detalhe: string
  visual: ReactNode
  caminho: string | null
}>

function Icone({ nome }: { nome: NomeIcone }) {
  return <Icon name={nome} className="text-primary" />
}

function instante(iso: string | null): number {
  const valor = iso === null ? Number.NaN : Date.parse(iso)
  return Number.isNaN(valor) ? 0 : valor
}

type Consulta = Parameters<typeof telaDaLeitura>[0] & { refetch: () => unknown }

function estadoDasLeituras(consultas: readonly Consulta[]) {
  const telas = consultas.map(telaDaLeitura)
  return {
    carregando: telas.includes("carregando"),
    falhou: telas.some((tela) => tela !== "dados" && tela !== "carregando"),
    tentar: () => {
      for (const consulta of consultas) {
        if (telaDaLeitura(consulta) !== "dados") void consulta.refetch()
      }
    },
  }
}

/** O que a pessoa já pôs na comunidade, do mais novo para o mais antigo. */
export function Publicado({ className }: { className?: string }) {
  const navegar = useNavigate()
  const perguntas = useMinhasPerguntas()
  const desapegos = useMeusDesapegos()
  const indicacoes = useMinhasIndicacoes()
  const leitura = estadoDasLeituras([perguntas, desapegos, indicacoes])
  const ir = (href: string) => void navegar({ href })

  const minhasPerguntas =
    telaDaLeitura(perguntas) === "dados" ? perguntasDasMinhas(perguntas.data?.pages ?? []) : []
  const meusDesapegos =
    telaDaLeitura(desapegos) === "dados" ? desapegosDosMeus(desapegos.data?.pages ?? []) : []
  const minhasIndicacoes = telaDaLeitura(indicacoes) === "dados" ? (indicacoes.data ?? []) : []
  const itens: ItemPublicado[] = [
    ...minhasPerguntas.map((pergunta) => ({
      id: `pergunta-${pergunta.id}`,
      em: instante(pergunta.criadaEm),
      titulo: pergunta.titulo,
      detalhe: pergunta.resolvida
        ? "Pergunta resolvida"
        : pergunta.respostas === 0
          ? "Pergunta sem resposta ainda"
          : contar(pergunta.respostas, "resposta", "respostas"),
      visual: <Icone nome="forum" />,
      caminho: caminhoComParametros("pergunta", { id: pergunta.id }),
    })),
    ...meusDesapegos.map((anuncio) => ({
      id: `desapego-${anuncio.id}`,
      em: instante(anuncio.criadoEm),
      titulo: anuncio.titulo,
      detalhe: [rotuloDaSituacao(anuncio), rotuloDoPreco(anuncio.precoCents)]
        .filter(Boolean)
        .join(", "),
      visual: <FotoDesapego fotos={anuncio.foto === null ? [] : [anuncio.foto]} />,
      caminho: caminhoComParametros("anuncio", { id: anuncio.id }),
    })),
    ...minhasIndicacoes.map((indicacao) => ({
      id: `indicacao-${indicacao.id}`,
      em: instante(`${indicacao.dia}T00:00:00`),
      titulo: indicacao.negocio,
      detalhe: "Você indicou",
      visual: <Icone nome="handshake" />,
      caminho: caminhoComParametros("negocio", { id: indicacao.negocioId }),
    })),
  ].sort((a, b) => b.em - a.em)

  if (itens.length === 0 && !leitura.carregando && !leitura.falhou) {
    return (
      <section aria-labelledby="titulo-indicaria" className={cn("min-w-0", className)}>
        <h2 id="titulo-indicaria" className={TITULO}>
          Quem você indicaria?
        </h2>
        <p className="mt-1 text-corpo text-muted-foreground">
          Um nome de confiança ajuda quem acabou de chegar. O seu não aparece.
        </p>
        <div className="mt-3 flex flex-wrap gap-1">
          <Botao icone="handshake" onClick={() => ir("/indicar")}>
            Indicar um negócio
          </Botao>
          <Botao
            variante="texto"
            onClick={() => void irParaPerguntar({ navegar, origem: "/voce" })}
          >
            Fazer uma pergunta
          </Botao>
        </div>
      </section>
    )
  }

  const aba: AbaDasContribuicoes =
    minhasPerguntas.length > 0 ? "perguntas" : meusDesapegos.length > 0 ? "desapegos" : "indicacoes"
  return (
    <section aria-labelledby="titulo-publicado" className={cn("min-w-0", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-publicado" className={TITULO}>
          O que você publicou
        </h2>
        <Botao
          variante="texto"
          tamanho="p"
          className="-my-3 -mr-3"
          aria-label="Ver tudo o que você publicou"
          onClick={() => ir(caminhoDasContribuicoes(aba))}
        >
          Ver tudo
        </Botao>
      </div>
      {leitura.falhou && (
        <AvisoDeReleitura
          texto="Não foi possível carregar tudo o que você publicou."
          tentar={leitura.tentar}
          className="py-2"
        />
      )}
      {leitura.carregando && itens.length === 0 ? (
        <div role="status" aria-label="Carregando o que você publicou" className="mt-3">
          <Esqueleto variante="linha" />
        </div>
      ) : (
        <div className="divide-y divide-linha">
          {itens.slice(0, NO_RESUMO).map((item) => (
            <AreaToque
              key={item.id}
              onClick={() => {
                if (item.caminho !== null) ir(item.caminho)
              }}
              className="flex items-center gap-3 py-3"
            >
              <span className="grid size-14 flex-none place-items-center overflow-hidden rounded-grande bg-secondary">
                {item.visual}
              </span>
              <span className="min-w-0 flex-1">
                <b className="line-clamp-2 text-corpo font-semibold wrap-break-word">
                  {item.titulo}
                </b>
                <span className="block text-corpo-p text-muted-foreground">{item.detalhe}</span>
              </span>
              <Icon name="chevron_right" className="flex-none text-muted-foreground" />
            </AreaToque>
          ))}
        </div>
      )}
    </section>
  )
}

/** Negócios e desapegos guardados num trilho; o resto fica em `/salvos`. */
export function SalvosDoResumo({ className }: { className?: string }) {
  const navegar = useNavigate()
  const negocios = useNegociosSalvosDaConta()
  const desapegos = useDesapegosSalvosDaConta()
  const leitura = estadoDasLeituras([negocios, desapegos])
  const ir = (href: string) => void navegar({ href })
  const cartoes = [
    ...(telaDaLeitura(negocios) === "dados"
      ? negociosSalvosDaConta(negocios.data?.pages ?? [])
      : []
    ).map((negocio) => <CartaoDoNegocioSalvo key={`n-${negocio.id}`} negocio={negocio} />),
    ...(telaDaLeitura(desapegos) === "dados"
      ? desapegosSalvosDaConta(desapegos.data?.pages ?? [])
      : []
    ).map((anuncio) => <CartaoDoDesapegoSalvo key={`d-${anuncio.id}`} anuncio={anuncio} />),
  ].slice(0, NO_TRILHO)
  const perguntas = usePerguntasSalvasDaConta()
  const semCartao = cartoes.length === 0 && !leitura.carregando && !leitura.falhou
  const semPergunta = perguntas.data !== undefined && perguntas.data.length === 0
  /* o Guia não aparece aqui: só pergunta por ele quando é o que falta para saber se há o que ver */
  const guia = useGuiaSalvosDaConta(semCartao && semPergunta)
  const semNada =
    leitura.carregando ||
    perguntas.isPending ||
    (semCartao && semPergunta && !guia.isError && !guia.data?.length)

  return (
    <section aria-labelledby="titulo-salvos" className={cn("min-w-0", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-salvos" className={TITULO}>
          Salvos
        </h2>
        {!semNada && (
          <Botao variante="texto" tamanho="p" className="-my-3 -mr-3" onClick={() => ir("/salvos")}>
            Ver salvos
          </Botao>
        )}
      </div>
      {leitura.falhou && (
        <AvisoDeReleitura
          texto="Não foi possível carregar tudo o que você salvou."
          tentar={leitura.tentar}
          className="py-2"
        />
      )}
      {cartoes.length > 0 ? (
        <Trilho rotulo="Negócios e desapegos salvos" className="-mx-4 mt-3">
          {cartoes}
        </Trilho>
      ) : leitura.carregando ? (
        <div role="status" aria-label="Carregando seus salvos" className="mt-3">
          <Esqueleto variante="linha" />
        </div>
      ) : leitura.falhou ? null : (
        <>
          <p className="mt-1 text-corpo text-muted-foreground">
            Guarde um negócio ou um desapego e ele fica aqui.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Botao variante="tonal" onClick={() => ir("/negocios")}>
              Ver negócios
            </Botao>
            <Botao variante="texto" onClick={() => ir("/comunidade?aba=desapegos")}>
              Ver desapegos
            </Botao>
          </div>
        </>
      )}
    </section>
  )
}

/** As perguntas seguidas; sem nenhuma (ou sem leitura), o bloco não aparece. */
export function PerguntasSeguidas({ className }: { className?: string }) {
  const navegar = useNavigate()
  const consulta = usePerguntasSalvasDaConta()
  if (telaDaLeitura(consulta) !== "dados" || (consulta.data ?? []).length === 0) return null
  return (
    <section aria-labelledby="titulo-seguidas" className={cn("min-w-0", className)}>
      <h2 id="titulo-seguidas" className={TITULO}>
        Perguntas que você segue
      </h2>
      <Lista variante="linhas" className="mx-0 mt-3">
        {(consulta.data ?? []).slice(0, NO_RESUMO).map((pergunta) => (
          <LinhaAjuste
            key={pergunta.id}
            icone="forum"
            titulo={pergunta.titulo}
            desc={[pergunta.assunto, pergunta.resolvida ? "Resolvida" : ""]
              .filter(Boolean)
              .join(" · ")}
            onClick={() => {
              const caminho = caminhoComParametros("pergunta", { id: pergunta.id })
              if (caminho !== null) void navegar({ href: caminho })
            }}
          />
        ))}
      </Lista>
    </section>
  )
}
