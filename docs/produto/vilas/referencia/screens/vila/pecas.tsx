import * as React from "react"
import churrasqueira from "@/assets/clube/churrasqueira.webp"
import caderno from "@/assets/vila/caderno.webp"
import caixa from "@/assets/vila/caixa.webp"
import casinha from "@/assets/vila/casinha.webp"
import chave from "@/assets/vila/chave.webp"
import conserto from "@/assets/vila/conserto.webp"
import correio from "@/assets/vila/correio.webp"
import guarita from "@/assets/vila/guarita.webp"
import megafone from "@/assets/vila/megafone.webp"
import urna from "@/assets/vila/urna.webp"
import bosque from "@/assets/vila/lugar-bosque.webp"
import casa from "@/assets/vila/lugar-casa.webp"
import jardim from "@/assets/vila/lugar-jardim.webp"
import portaria from "@/assets/vila/lugar-portaria.webp"
import quadra from "@/assets/vila/lugar-quadra.webp"
import quiosque from "@/assets/vila/lugar-quiosque.webp"
import rua from "@/assets/vila/lugar-rua.webp"
import salao from "@/assets/vila/lugar-salao.webp"
import verde from "@/assets/vila/lugar-verde.webp"
import { BarraVoltar, BotaoIcone, Estado, FolhaCabecalho, Icon, useRolado } from "@/ds"
import { cn } from "@/lib/utils"
import { vibrar } from "@/lib/toque"
import { abrirVila, fecharFolha, mudar, useEstado, voltar, type SecaoVila } from "@/app/store"
import { NaoCarregou, rolagem } from "@/screens/clube/pecas"
import { avisosDaVila, votacoesDe, aberta, type EstadoVila, type NomeFoto, type TipoVisita } from "@/data/vila-morador"

/* Arte da vila: recortes da maquete e da grade de objetos feitas para ela */
export const FOTO: Record<NomeFoto, string> = { portaria, jardim, quadra, bosque, salao, quiosque, verde, rua, casa, megafone }
export const OBJ = { churrasqueira, caderno, caixa, casa: casinha, chave, conserto, correio, urna }
export const OBJ_DA_VISITA: Record<TipoVisita, string> = { visita: guarita, servico: conserto, entrega: caixa }

export const useVila = () => {
  const e = useEstado()
  return { e, v: e.vila }
}
export const mora = (v: EstadoVila) => v.situacao === "morador"
const novidades = (v: EstadoVila) => avisosDaVila(v).some((a) => !v.lidos.includes(a.id)) || votacoesDe(v).some((x) => aberta(x) && !v.votos[x.id])

const ABAS: [SecaoVila, string, string][] = [
  ["inicio", "home", "Início"],
  ["visitas", "group", "Visitas"],
  ["encomendas", "local_shipping", "Encomendas"],
  ["avisos", "campaign", "Avisos"],
  ["mais", "menu", "Mais"],
]
/* Menu de baixo da vila, igual ao do app; as telas trocam no lugar */
export function MenuVila({ atual }: { atual: SecaoVila }) {
  const { v } = useVila()
  const marca: Partial<Record<SecaoVila, string | false>> = {
    visitas: !!v.chegada && "alguém na portaria",
    encomendas: v.encomendas.some((x) => x.estado === "esperando") && "encomenda para retirar",
    avisos: novidades(v) && "novidades",
  }
  return (
    <nav aria-label="Menu da vila" className="flex min-h-20 flex-none justify-around bg-barra px-2 pt-3 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--linha)]">
      {ABAS.map(([id, icone, nome]) => {
        const on = id === atual
        return (
          <button key={id} type="button" aria-current={on ? "page" : undefined} onClick={() => { vibrar(6); abrirVila(id) }} className={cn("flex max-w-[84px] min-w-0 flex-1 flex-col items-center gap-1 text-aba outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40", on ? "font-bold text-foreground" : "font-medium text-muted-foreground")}>
            <span className={cn("relative grid h-8 w-[min(60px,100%)] place-items-center rounded-grande", on && "bg-secondary")}>
              <Icon name={icone} fill={on} className={cn(on && "text-primary")} />
              {marca[id] && <span className="absolute top-0.5 right-3 size-2.5 rounded-pilula bg-fechado ring-2 ring-barra" aria-hidden="true" />}
            </span>
            {nome}
            {marca[id] && <span className="sr-only">, {marca[id]}</span>}
          </button>
        )
      })}
    </nav>
  )
}
const SemVila = () => (
  <Estado tipo="sem-permissao" titulo="Só para quem mora na vila" descricao="Peça a entrada com o código que a administração entrega aos moradores." acao="Entrar na minha vila" onAcao={() => abrirVila("entrar")} />
)
/* Moldura das telas: título que encolhe, erro com nova tentativa, menu de baixo ou rodapé.
   Com foto, o lugar abre de ponta a ponta e a folha branca vem por cima, como no Explorar. */
export function Moldura({ titulo, descricao, foto, rodape, aba, aberta: livre, children }: { titulo: string; descricao?: React.ReactNode; foto?: string; rodape?: React.ReactNode; aba?: SecaoVila; /* serve também para quem não mora na vila */ aberta?: boolean; children: React.ReactNode }) {
  const { e, v } = useVila()
  const [rolado, aoRolar] = useRolado(foto ? 190 : 48)
  const pode = livre || mora(v)
  return (
    <div className="absolute inset-0 flex flex-col bg-background">
      {!foto || rolado ? <BarraVoltar titulo={titulo} rolado={rolado} onVoltar={voltar} /> : <BotaoIcone variante="vidro" icone="arrow_back" rotulo="Voltar" onClick={voltar} className="absolute top-2 left-2 z-20" />}
      <div className={cn(rolagem, "pb-10", !foto && "pt-16")} onScroll={aoRolar}>
        {foto && <img src={foto} alt="" draggable={false} className="block h-[min(17rem,36cqh)] w-full object-cover" />}
        <div className={cn(foto && "relative -mt-7 rounded-t-folha bg-background pt-4")}>
          <header className="px-4 pt-1 pb-2">
            <h1 className="disp text-titulo-1 leading-tight font-bold text-balance [overflow-wrap:anywhere]">{titulo}</h1>
            {descricao && <p className="mt-1 text-corpo-p leading-5 text-muted-foreground">{descricao}</p>}
          </header>
          {e.erro ? <NaoCarregou /> : pode ? children : <SemVila />}
        </div>
      </div>
      {rodape && !e.erro && pode && <div className="flex-none bg-background px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-1px_0_var(--linha)]">{rodape}</div>}
      {aba && <MenuVila atual={aba} />}
    </div>
  )
}
/* Objeto em quadrado verde, como os atalhos do Explorar */
export const Objeto = ({ src, className }: { src: string; className?: string }) => (
  <span aria-hidden="true" className={cn("block flex-none overflow-hidden bg-cena", className)}>
    <img src={src} alt="" draggable={false} className="size-full object-cover" />
  </span>
)
export const erroFolha = (t: string) => (t ? <p role="alert" className="text-corpo-p leading-5 text-destructive">{t}</p> : null)
export function Dado({ icone, children }: { icone: string; children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-3 text-corpo leading-6">
      <Icon name={icone} className="flex-none text-primary" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </p>
  )
}
export const Sumiu = ({ titulo }: { titulo: string }) => (
  <>
    <FolhaCabecalho titulo={titulo} />
    <Estado titulo="Não está mais aqui" descricao="Pode ter sido cancelado." acao="Fechar" onAcao={fecharFolha} />
  </>
)
export const tentarDeNovo = () => mudar((x) => { x.erro = false })
