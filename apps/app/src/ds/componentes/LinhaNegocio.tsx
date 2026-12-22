import type { ReactNode } from "react"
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
  salvo: boolean
  /** termos buscados, para marcar no nome e no tipo */
  destaque?: string[]
  semFoto?: ReactNode
  aoAbrir: () => void
  aoAlternarSalvo: () => void
}

export function LinhaNegocio({
  negocio,
  status,
  atributos,
  indicacoes,
  salvo,
  destaque,
  semFoto,
  aoAbrir,
  aoAlternarSalvo,
}: PropsLinhaNegocio) {
  const aquecer = () => preCarregar(capaDe(negocio))
  return (
    <Deslizavel salvo={salvo} aoAlternar={aoAlternarSalvo}>
      {(arrastou) => (
        <>
          <button
            type="button"
            onClick={() => {
              if (!arrastou.current) aoAbrir()
            }}
            onPointerEnter={aquecer}
            onPointerDown={aquecer}
            className="toque flex min-w-0 flex-1 items-start gap-3.5 rounded-grande py-4 text-left"
          >
            <Miniatura negocio={negocio} semFoto={semFoto} />
            <span className="block min-w-0 flex-1 pt-0.5">
              <b className="block text-corpo font-semibold text-foreground">
                {marcar(negocio.nome, destaque)}
              </b>
              <span className="block text-corpo-p text-muted-foreground">
                {marcar(negocio.tipo, destaque)}
                {negocio.bairro ? `, ${negocio.bairro}` : ""}
              </span>
              <LinhaDeFatos status={status} atributos={atributos} />
              {indicacoes && (
                <span className="mt-1 flex items-center gap-1.5 text-corpo-p font-medium text-foreground">
                  <SeloB forma="sol" className="size-5 flex-none" />
                  {indicacoes.rotulo}
                  {indicacoes.voce && (
                    <span className="ml-0.5 inline-flex h-5 items-center gap-0.5 rounded-pilula bg-secondary pr-2 pl-1 text-legenda font-semibold text-secondary-foreground">
                      <Icon name="check" className="text-corpo-p" />
                      Você
                    </span>
                  )}
                </span>
              )}
            </span>
          </button>
          <BotaoSalvar salvo={salvo} aoAlternar={aoAlternarSalvo} className="mt-1.5 -mr-3" />
        </>
      )}
    </Deslizavel>
  )
}

export const Linha = LinhaNegocio
