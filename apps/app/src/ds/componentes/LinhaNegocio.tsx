import type { ReactNode, RefObject } from "react"
import type { Atributo, Indicacoes, Negocio, Status } from "../negocio"
import { BotaoSalvar } from "./BotaoSalvar"
import { Deslizavel } from "./Deslizavel"
import { Icon } from "./Icon"
import { capaDe, Miniatura, preCarregar } from "./Miniatura"
import { marcar } from "./marcar"
import { SeloB } from "./Selo"
import { LinhaDeFatos } from "./StatusLinha"

export type PropsLinhaNegocio = {
  negocio: Negocio
  status?: Status | null
  atributos?: Atributo[]
  indicacoes?: Indicacoes
  salvo?: boolean
  /** Item aberto ao lado, na lista em colunas. */
  atual?: boolean
  /** termos buscados, para marcar no nome e no tipo */
  destaque?: string[]
  semFoto?: ReactNode
  /** miniatura menor, como na aba Negócios */
  compacta?: boolean
  aoAbrir: () => void
  /** sem isto a linha não mostra o marcador (a lista não sabe se está salvo) */
  aoAlternarSalvo?: () => void
}

export function LinhaNegocio({
  negocio,
  status,
  atributos,
  indicacoes,
  salvo = false,
  atual = false,
  destaque,
  semFoto,
  compacta = false,
  aoAbrir,
  aoAlternarSalvo,
}: PropsLinhaNegocio) {
  const aquecer = () => preCarregar(capaDe(negocio))
  const conteudo = (arrastou?: RefObject<boolean>) => (
    <button
      type="button"
      aria-current={atual ? "true" : undefined}
      onClick={() => {
        if (arrastou?.current !== true) aoAbrir()
      }}
      onPointerEnter={aquecer}
      onPointerDown={aquecer}
      className={`toque flex w-full min-w-0 flex-[1_1_12rem] flex-wrap gap-3 rounded-grande text-left ${compacta ? "items-center py-3" : "items-start py-4"} ${atual ? "bg-ceu" : ""}`}
    >
      <Miniatura negocio={negocio} semFoto={semFoto} tamanho={compacta ? 56 : 88} />
      <span className="block min-w-0 flex-[1_1_7rem] pt-0.5 wrap-break-word">
        <b className="block text-corpo font-semibold text-foreground">
          {marcar(negocio.nome, destaque)}
        </b>
        <span
          className={`block text-corpo-p ${atual ? "text-ceu-foreground" : "text-muted-foreground"}`}
        >
          {marcar(negocio.tipo, destaque)}
          {negocio.bairro ? `, ${negocio.bairro}` : ""}
        </span>
        <LinhaDeFatos status={status} atributos={atributos} />
        {indicacoes && (
          <span className="mt-1 flex flex-wrap items-center gap-1 text-corpo-p font-medium text-foreground">
            {compacta ? (
              <Icon name="thumb_up" fill className="text-corpo text-primary" />
            ) : (
              <SeloB forma="sol" className="size-5 flex-none" />
            )}
            {indicacoes.rotulo}
            {indicacoes.voce && (
              <span className="ml-0.5 inline-flex min-h-5 max-w-full flex-wrap items-center gap-0.5 rounded-pilula bg-secondary pr-2 pl-1 text-legenda font-semibold text-secondary-foreground">
                <Icon name="check" className="text-corpo-p" />
                Você
              </span>
            )}
          </span>
        )}
      </span>
    </button>
  )
  if (aoAlternarSalvo === undefined) return conteudo()
  return (
    <Deslizavel salvo={salvo} aoAlternar={aoAlternarSalvo}>
      {(arrastou) => (
        <>
          {conteudo(arrastou)}
          <BotaoSalvar salvo={salvo} aoAlternar={aoAlternarSalvo} className="mt-1 -mr-3 ml-auto" />
        </>
      )}
    </Deslizavel>
  )
}

export const Linha = LinhaNegocio
