import { type ReactNode, useState } from "react"
import type { Negocio, ServicoDaFicha } from "@/lib/dados/negocios"
import type { VinculoComAVila } from "@/lib/dados/vila"
import {
  AreaToque,
  Botao,
  CapaNegocio,
  contar,
  Icon,
  type MidiaComDescricao,
  type NomeIcone,
  useDisposicao,
} from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { formaDaCategoria, iconeDaCategoria } from "@/src/inicio/categorias"
import { modosDe, textoDoPagamento } from "@/src/negocios/atendimento"
import { descricao, segmento } from "@/src/negocios/busca"
import { precoDoServico } from "@/src/negocios/ficha"
import { VILA_DE_MANAUS } from "@/src/voce/vila-militar"

const SERVICOS_A_VISTA = 4

/** A abertura da ficha: igual na página comum e na prévia do dono. */
export function CapaDaFicha({
  negocio,
  aoFalharImagem,
}: {
  negocio: Negocio
  aoFalharImagem?: (() => void) | undefined
}) {
  const { umaColuna } = useDisposicao()
  const fotos: MidiaComDescricao[] = negocio.fotos.map((foto) => ({
    tipo: "foto",
    src: foto.url,
    largura: 4,
    altura: 3,
    descricao: foto.descricao,
  }))
  const comFoto = fotos.length > 0
  return (
    <CapaNegocio
      nome={negocio.nome}
      fotos={fotos}
      altura={comFoto ? alturaDaFoto(umaColuna) : 336}
      arte={{
        id: negocio.id,
        forma: formaDaCategoria(negocio.categoria),
        icone: iconeDaCategoria(negocio.categoria),
      }}
      {...(aoFalharImagem === undefined ? {} : { aoFalharImagem })}
    >
      <p className="mt-2 text-corpo opacity-90">
        {[segmento(negocio), negocio.cidade].filter((parte) => parte !== "").join(", ")}
      </p>
      {negocio.indicacoes > 0 && (
        <p
          className={cn(
            "mt-2 flex items-center gap-1 text-corpo-p font-semibold",
            comFoto && "text-ceu",
          )}
        >
          <Icon name="thumb_up" fill className="text-subtitulo" />
          {contar(negocio.indicacoes, "família indica", "famílias indicam")}
        </p>
      )}
    </CapaNegocio>
  )
}

/** Com foto, a capa ocupa pouco mais de metade da tela do celular. */
export function alturaDaFoto(umaColuna: boolean): number {
  if (!umaColuna || typeof window === "undefined") return 400
  return Math.round(Math.min(500, Math.max(360, window.innerHeight * 0.54)))
}

export function Info({
  icone,
  rotulo,
  detalhe,
  onClick,
  children,
}: {
  icone: NomeIcone
  /** o que é o dado, para quem não vê o ícone */
  rotulo: string
  detalhe?: string | undefined
  onClick?: (() => void) | undefined
  children: ReactNode
}) {
  const conteudo = (
    <>
      <Icon name={icone} className="flex-none text-titulo-2 text-primary" />
      <span className="min-w-0 flex-1 text-left">
        <span className="sr-only">{rotulo}: </span>
        <span className="block text-corpo whitespace-pre-line wrap-break-word">{children}</span>
        {detalhe !== undefined && (
          <span className="block text-corpo-p text-muted-foreground">{detalhe}</span>
        )}
      </span>
      {onClick !== undefined && (
        <Icon name="chevron_right" className="flex-none text-muted-foreground" />
      )}
    </>
  )
  const classe = "flex w-full items-start gap-3 py-3"
  return onClick === undefined ? (
    <div className={classe}>{conteudo}</div>
  ) : (
    <AreaToque onClick={onClick} className={cn("rounded-grande", classe)}>
      {conteudo}
    </AreaToque>
  )
}

function Servico({ servico, comDono }: { servico: ServicoDaFicha; comDono: boolean }) {
  const detalhe = (servico.descricao ?? "").trim()
  return (
    <li className="py-3 text-corpo">
      <span className="flex items-baseline justify-between gap-4">
        <span className={cn("min-w-0 wrap-break-word", detalhe !== "" && "font-semibold")}>
          {servico.titulo}
        </span>
        {/* "Sob consulta" é escolha do dono; sem dono, a falta de preço não diz nada */}
        {(comDono || servico.precoCentavos !== null) && (
          <span className="num flex-none text-corpo-p text-muted-foreground">
            {precoDoServico(servico.precoCentavos)}
          </span>
        )}
      </span>
      {detalhe !== "" && (
        <span className="block text-corpo-p text-muted-foreground wrap-break-word">{detalhe}</span>
      )}
    </li>
  )
}

export function Resumo({ negocio }: { negocio: Negocio }) {
  const texto = (descricao(negocio) ?? "").trim()
  if (texto === "") return null
  return (
    <p className="text-corpo-g leading-[1.625rem] text-pretty whitespace-pre-line wrap-break-word">
      {texto}
    </p>
  )
}

/** Como atende, em duas colunas, com o ícone de cada modo. A vila só vem para quem mora nela. */
export function ComoAtende({
  modos,
  vila,
}: {
  modos: readonly string[]
  vila?: VinculoComAVila | undefined
}) {
  const itens: { id: string; icone: NomeIcone; rotulo: string }[] = [
    ...(vila === undefined
      ? []
      : [
          {
            id: "vila",
            icone: "holiday_village" as const,
            rotulo: `${vila === "mora" ? "Mora" : "Entrega"} na ${VILA_DE_MANAUS}`,
          },
        ]),
    ...modosDe(modos),
  ]
  if (itens.length === 0) return null
  return (
    <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3" aria-label="Como atende">
      {itens.map((modo) => (
        <li key={modo.id} className="flex min-w-0 items-center gap-2 text-corpo-p font-medium">
          <Icon name={modo.icone} className="flex-none text-titulo-3 text-primary" />
          <span className="min-w-0 wrap-break-word">{modo.rotulo}</span>
        </li>
      ))}
    </ul>
  )
}

export function OQueFaz({
  servicos,
  comDono,
}: {
  servicos: readonly ServicoDaFicha[]
  comDono: boolean
}) {
  const [todos, setTodos] = useState(false)
  if (servicos.length === 0) return null
  const longa = servicos.length > SERVICOS_A_VISTA + 1
  const visiveis = longa && !todos ? servicos.slice(0, SERVICOS_A_VISTA) : servicos
  return (
    <section aria-label="O que faz" className="mt-10">
      <h2 className="disp text-titulo-2 leading-7">O que faz</h2>
      <ul className="mt-2 divide-y divide-linha">
        {visiveis.map((servico) => (
          <Servico key={servico.id} servico={servico} comDono={comDono} />
        ))}
      </ul>
      {longa && (
        <Botao
          variante="texto"
          tamanho="p"
          aria-expanded={todos}
          onClick={() => setTodos((antes) => !antes)}
          className="mt-1 -ml-3"
        >
          {todos
            ? "Ver menos"
            : `Ver mais ${contar(servicos.length - SERVICOS_A_VISTA, "item", "itens")}`}
          <Icon name="expand_more" className={cn("mov text-titulo-3", todos && "rotate-180")} />
        </Botao>
      )}
    </section>
  )
}

/** Bairros, horário e pagamento como o dono informou. `children`: outros contatos do negócio. */
export function OndeEQuando({
  negocio,
  vila,
  children,
}: {
  negocio: Pick<Negocio, "bairros" | "horario" | "cidade" | "pagamentos">
  /** só na resposta de quem mora na vila (decisão 0005); a prévia do dono não passa */
  vila?: VinculoComAVila | undefined
  children?: ReactNode
}) {
  const horario = (negocio.horario ?? "").trim()
  const pagamento = textoDoPagamento(negocio.pagamentos)
  if (
    vila !== "mora" &&
    horario === "" &&
    pagamento === "" &&
    negocio.bairros.length === 0 &&
    children === undefined
  )
    return null
  return (
    <section aria-label="Onde e quando" className="mt-10">
      <h2 className="disp text-titulo-2 leading-7">Onde e quando</h2>
      {vila === "mora" && (
        <Info
          icone="holiday_village"
          rotulo="Onde fica"
          detalhe="Vila Militar de Ajuricaba, São Lázaro, Manaus"
        >
          {VILA_DE_MANAUS}
        </Info>
      )}
      {negocio.bairros.length > 0 && (
        <Info
          icone="location_on"
          rotulo="Bairros atendidos"
          detalhe={negocio.cidade === "" ? undefined : negocio.cidade}
        >
          Atende {negocio.bairros.join(", ")}
        </Info>
      )}
      {horario !== "" && (
        <Info icone="schedule" rotulo="Horário de atendimento">
          {horario}
        </Info>
      )}
      {pagamento !== "" && (
        <Info icone="payments" rotulo="Pagamento">
          {pagamento}
        </Info>
      )}
      {children}
    </section>
  )
}
