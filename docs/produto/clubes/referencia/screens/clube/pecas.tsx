import * as React from "react"
import { QRCodeSVG } from "qrcode.react"
import { ARTE, type NomeArte } from "./arte"
import { cn } from "@/lib/utils"
import { BarraVoltar, Botao, BotaoIcone, Estado, Etiqueta, Faixa, Icon, useRolado } from "@/ds"
import { abrirClube, abrirFolha, mudar, useEstado, voltar, type SecaoClube } from "@/app/store"
import { vibrar } from "@/lib/toque"
import { dadosDe, vinculoDe } from "@/app/clube"
import { avisosDe, clubeDe, dataCheia, podeUsar, vencido, type DadosClube, type Reserva, type Vinculo } from "@/data/clube"

export const rolagem = "sem-barra min-h-0 flex-1 overflow-y-auto overscroll-contain"
export const tituloParte = "disp px-4 pt-7 pb-2 text-titulo-3 leading-7 font-semibold"
export const blocoLista = "mx-4 divide-y divide-linha rounded-folha bg-card"

const ABAS: [SecaoClube, string, string][] = [
  ["inicio", "home", "Início"],
  ["reservar", "calendar_month", "Reservar"],
  ["agenda", "event", "Agenda"],
  ["carteirinha", "badge", "Carteirinha"],
  ["mais", "menu", "Mais"],
]
/* Menu de baixo do clube, igual ao do app; as telas trocam no lugar */
export function MenuClube({ atual }: { atual: SecaoClube }) {
  const { d, clube } = useClube()
  const novos = avisosDe(d, clube.id).some((a) => !d.lidos.includes(a.id))
  return (
    <nav aria-label="Menu do clube" className="flex min-h-20 flex-none justify-around bg-barra px-2 pt-3 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--linha)]">
      {ABAS.map(([id, icone, nome]) => {
        const on = id === atual
        return (
          <button key={id} type="button" aria-current={on ? "page" : undefined} onClick={() => { vibrar(6); abrirClube(id) }} className={cn("flex max-w-[84px] min-w-0 flex-1 flex-col items-center gap-1 text-aba outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40", on ? "font-bold text-foreground" : "font-medium text-muted-foreground")}>
            <span className={cn("relative grid h-8 w-[min(60px,100%)] place-items-center rounded-grande", on && "bg-secondary")}>
              <Icon name={icone} fill={on} className={cn(on && "text-primary")} />
              {id === "mais" && novos && <span className="absolute top-0.5 right-3 size-2.5 rounded-pilula bg-fechado ring-2 ring-barra" aria-hidden="true" />}
            </span>
            {nome}
            {id === "mais" && novos && <span className="sr-only">, avisos novos</span>}
          </button>
        )
      })}
    </nav>
  )
}
/* Tela que abre com o lugar de ponta a ponta e a folha branca por cima, como o Explorar */
export function MolduraLugar({ foto, titulo, descricao, rodape, children }: { foto: string; titulo: string; descricao?: React.ReactNode; rodape?: React.ReactNode; children: React.ReactNode }) {
  const e = useEstado()
  const v = vinculoDe(e)
  const [rolado, aoRolar] = useRolado(190)
  return (
    <div className="absolute inset-0 flex flex-col bg-background">
      {rolado ? <BarraVoltar titulo={titulo} rolado onVoltar={voltar} /> : <BotaoIcone variante="vidro" icone="arrow_back" rotulo="Voltar" onClick={voltar} className="absolute top-2 left-2 z-20" />}
      <div className={cn(rolagem, "pb-10")} onScroll={aoRolar}>
        <img src={foto} alt="" draggable={false} className="block h-[min(17rem,36cqh)] w-full object-cover" />
        <div className="relative -mt-7 rounded-t-folha bg-background pt-1">
          <header className="px-4 pt-4 pb-2">
            <h1 className="disp text-titulo-1 leading-tight font-bold text-balance [overflow-wrap:anywhere]">{titulo}</h1>
            {descricao && <p className="mt-1 text-corpo-p leading-5 text-muted-foreground">{descricao}</p>}
          </header>
          {e.erro ? <NaoCarregou /> : !v ? <SemClube /> : children}
        </div>
      </div>
      {rodape && !e.erro && v && <div className="flex-none bg-background px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-1px_0_var(--linha)]">{rodape}</div>}
    </div>
  )
}
/* Quantos vão e quantos faltam, sem dizer quem: um ponto por vaga */
export function Vagas({ cabem, vao }: { cabem: number; vao: number }) {
  return (
    <span className="flex flex-wrap gap-1" aria-hidden="true">
      {Array.from({ length: cabem }, (_, i) => <span key={i} className={cn("size-3 rounded-pilula", i < vao ? "bg-primary" : "shadow-[inset_0_0_0_1.5px_var(--contorno)]")} />)}
    </span>
  )
}

/* Moldura das telas do clube: voltar, título grande que encolhe, erro com nova tentativa e um rodapé fixo opcional. */
export function Moldura({ titulo, descricao, rodape, semVinculo, aba, children }: { /* tela do menu de baixo: mostra o menu no lugar do voltar */ aba?: SecaoClube; titulo: string; descricao?: string; rodape?: React.ReactNode; /* a tela serve também para quem não é sócio */ semVinculo?: boolean; children: React.ReactNode }) {
  const e = useEstado()
  const [rolado, aoRolar] = useRolado(48)
  const v = vinculoDe(e)
  return (
    <div className="absolute inset-0 flex flex-col bg-background">
      <BarraVoltar titulo={titulo} rolado={rolado} onVoltar={voltar} />
      <div className={cn(rolagem, "pt-16 pb-10")} onScroll={aoRolar}>
        <header className="px-4 pt-1 pb-2">
          <h1 className="disp text-titulo-1 leading-tight font-bold text-balance [overflow-wrap:anywhere]">{titulo}</h1>
          {descricao && <p className="mt-1 text-corpo-p leading-5 text-muted-foreground">{descricao}</p>}
        </header>
        {e.erro ? <NaoCarregou /> : !semVinculo && !v ? <SemClube /> : children}
      </div>
      {rodape && !e.erro && (v || semVinculo) && <div className="flex-none bg-background px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-1px_0_var(--linha)]">{rodape}</div>}
      {aba && <MenuClube atual={aba} />}
    </div>
  )
}
export const NaoCarregou = () => (
  <Estado tipo="erro" titulo="Não carregou" descricao="Algo falhou do nosso lado." acao="Tentar de novo" onAcao={() => mudar((x) => { x.erro = false })} />
)
export const SemClube = () => (
  <Estado tipo="sem-permissao" titulo="Você ainda não é sócio" descricao="Peça a entrada em um clube para reservar, convidar e participar." acao="Entrar em um clube" onAcao={() => abrirClube("entrar")} />
)

/* Vencido ou esperando a renovação: diz o que muda e leva ao próximo passo */
export function FaixaVinculo({ v }: { v: Vinculo }) {
  if (v.pedido)
    return (
      <Faixa icone="schedule" tom="ceu">
        <b className="font-semibold">Renovação em análise.</b> Quando o clube aprovar, tudo volta a funcionar. Protocolo {v.pedido.protocolo}.
      </Faixa>
    )
  if (!vencido(v)) return null
  return (
    <div className="mx-4 rounded-folha bg-destructive/10 p-4">
      <p className="text-corpo leading-6 font-semibold">Sua associação venceu em {dataCheia(v.validade)}</p>
      <p className="mt-0.5 text-corpo-p leading-5">Você continua vendo tudo. Para reservar e convidar, renove.</p>
      <Botao className="mt-3" onClick={() => abrirFolha({ tipo: "clube", qual: "renovar" })}>
        Renovar associação
      </Botao>
    </div>
  )
}
/* etiqueta com o ícone do tamanho do texto */
export function Marca({ tom, icone, children }: { tom: "sucesso" | "ceu" | "perigo" | "contorno"; icone: string; children: React.ReactNode }) {
  return (
    <Etiqueta tom={tom} className="h-auto min-h-6 max-w-full py-0.5 whitespace-normal">
      <Icon name={icone} className="text-corpo-p!" />
      {children}
    </Etiqueta>
  )
}
export function EtiquetaVinculo({ v }: { v: Vinculo }) {
  if (vencido(v)) return <Marca tom="perigo" icone="error">Vencido</Marca>
  if (v.estado === "analise") return <Marca tom="ceu" icone="schedule">Em análise</Marca>
  return <Marca tom="sucesso" icone="check_circle">Ativo</Marca>
}
export function EtiquetaReserva({ r }: { r: Reserva }) {
  if (r.estado === "cancelada") return <Etiqueta>Cancelada</Etiqueta>
  if (r.estado === "esperando") return <Marca tom="ceu" icone="schedule">Esperando o clube</Marca>
  return <Marca tom="sucesso" icone="check_circle">Confirmada</Marca>
}

/* Dia em destaque ao lado do que acontece nele */
export function Dia({ data, className }: { data: string; className?: string }) {
  const [a, m, d] = data.split("-").map(Number)
  const x = new Date(a, m - 1, d)
  return (
    <span className={cn("grid min-w-12 flex-none place-items-center rounded-medio bg-secondary px-1.5 py-1.5 text-secondary-foreground", className)} aria-hidden="true">
      <span className="text-legenda leading-4 font-semibold">{x.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span>
      <b className="disp num text-titulo-3 leading-6 font-bold">{d}</b>
    </span>
  )
}
/* Linha tocável com dia ou ícone na frente */
export function Linha({ data, icone, foto, arte, titulo, desc, extra, onClick }: { data?: string; icone?: string; foto?: string; arte?: NomeArte; titulo: string; desc?: React.ReactNode; extra?: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="toque flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
      {/* com a letra grande, o dia ou o ícone sobe e o texto ocupa a linha inteira */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
      {foto ? <img src={foto} alt="" draggable={false} className="size-18 flex-none rounded-medio object-cover" /> : arte ? <Objeto arte={arte} className="size-16 rounded-medio" /> : data ? <Dia data={data} /> : icone ? <span className="grid size-12 flex-none place-items-center rounded-medio bg-secondary text-primary"><Icon name={icone} /></span> : null}
      <span className="min-w-0 flex-1 basis-[9rem]">
        <b className="block text-corpo leading-6 font-semibold [overflow-wrap:anywhere]">{titulo}</b>
        {desc && <span className="block text-corpo-p leading-5 text-muted-foreground [overflow-wrap:anywhere]">{desc}</span>}
        {extra && <span className="mt-1.5 flex flex-wrap gap-1.5">{extra}</span>}
      </span>
      </span>
      <Icon name="chevron_right" className="text-muted-foreground" />
    </button>
  )
}
/* Objeto em quadrado verde, como os atalhos do Explorar */
export function Objeto({ arte, className }: { arte: NomeArte; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("block flex-none overflow-hidden bg-cena", className)}>
      <img src={ARTE[arte]} alt="" draggable={false} className="size-full object-cover" />
    </span>
  )
}
/* O código leva só letras e números sorteados: nenhum dado da pessoa */
export function Codigo({ valor, rotulo, apagado }: { valor: string; rotulo: string; apagado?: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <span className={cn("rounded-folha bg-background p-4", apagado && "opacity-25")}>
        <QRCodeSVG value={valor} size={176} level="M" marginSize={0} title={rotulo} className="block h-auto w-44 max-w-full" fgColor="var(--foreground)" bgColor="var(--background)" />
      </span>
      <span className={cn("num mt-2 text-titulo-3 leading-7 font-semibold tracking-widest", apagado && "line-through opacity-60")}>{valor}</span>
    </div>
  )
}
export const useClube = () => {
  const e = useEstado()
  const v = vinculoDe(e)
  const d: DadosClube = dadosDe(e)
  return { e, v, d, clube: clubeDe(e.clube.atual), pode: podeUsar(v) }
}
