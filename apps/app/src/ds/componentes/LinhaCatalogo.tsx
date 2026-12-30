import type { ReactNode } from "react"
import { cn } from "../cn"
import type { Atributo, Indicacoes, Negocio, Status } from "../negocio"
import { BotaoIcone } from "./BotaoIcone"
import { Deslizavel } from "./Deslizavel"
import { Icon } from "./Icon"
import { Miniatura, preCarregar } from "./Miniatura"
import { LinhaDeFatos } from "./StatusLinha"

/** Linha do catálogo. Com três fotos mostra o trabalho; sem elas fica curta e vai direto ao Chamar. */
export function LinhaCatalogo({
  negocio,
  status,
  atributos,
  indicacoes,
  fala,
  salvo,
  atual = false,
  totalFotos,
  semFoto,
  aoAbrir,
  aoAlternarSalvo,
  onChamar,
  chamando = false,
  aoFalharImagem,
}: {
  negocio: Negocio
  status?: Status | null
  atributos?: Atributo[]
  indicacoes?: Indicacoes
  /** frase de quem indicou */
  fala?: string
  salvo: boolean
  /** item aberto ao lado, na lista em colunas */
  atual?: boolean
  /** quantas o negócio tem, quando a lista só traz as primeiras */
  totalFotos?: number | undefined
  /** substitui o desenho padrão quando não há foto */
  semFoto?: ReactNode
  aoAbrir: () => void
  aoAlternarSalvo: () => void
  /** sem isto não há botão: o negócio não tem WhatsApp */
  onChamar?: (() => void) | undefined
  chamando?: boolean
  /** a URL assinada pode ter vencido: quem lê a lista decide reler */
  aoFalharImagem?: () => void
}) {
  const todas = negocio.fotos ?? []
  const fotos = todas.filter((f) => f.tipo === "foto").slice(0, 3)
  const mostra = fotos.length === 3
  const total = totalFotos ?? todas.length
  return (
    <Deslizavel salvo={salvo} aoAlternar={aoAlternarSalvo}>
      {(arrastou) => {
        const abrir = () => {
          if (!arrastou.current) aoAbrir()
        }
        return (
          <div
            className={cn(
              "min-w-0 flex-1",
              mostra ? "pt-4 pb-6" : "py-3",
              atual && "rounded-grande bg-ceu px-2",
            )}
          >
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                aria-current={atual ? "true" : undefined}
                onClick={abrir}
                onPointerDown={() => preCarregar(fotos[0]?.src)}
                className="toque flex min-w-0 flex-[1_1_12rem] flex-wrap items-center gap-3 rounded-grande text-left"
              >
                {!mostra && <Miniatura negocio={negocio} tamanho={56} semFoto={semFoto} />}
                <span className="min-w-0 flex-[1_1_7rem] wrap-break-word">
                  <b className={mostra ? "disp block text-titulo-3" : "text-corpo font-semibold"}>
                    {negocio.nome}
                  </b>
                  <span
                    className={cn(
                      "block text-corpo-p",
                      atual ? "text-ceu-foreground" : "text-muted-foreground",
                    )}
                  >
                    {negocio.tipo}
                    {negocio.bairro ? `, ${negocio.bairro}` : ""}
                  </span>
                  <LinhaDeFatos status={status} atributos={atributos} />
                  {indicacoes && (
                    <span className="mt-0.5 flex items-center gap-1 text-corpo-p font-semibold text-primary">
                      <Icon name="thumb_up" fill className="text-corpo" />
                      {indicacoes.rotulo}
                    </span>
                  )}
                </span>
              </button>
              {onChamar && (
                <BotaoIcone
                  variante="tonal"
                  icone="chat"
                  preenchido
                  rotulo={`Chamar ${negocio.nome} no WhatsApp`}
                  carregando={chamando}
                  onClick={onChamar}
                />
              )}
              {/* alternativa ao gesto de deslizar */}
              <BotaoIcone
                icone="bookmark"
                preenchido={salvo}
                rotulo={salvo ? "Remover dos salvos" : "Salvar"}
                aria-pressed={salvo}
                onClick={aoAlternarSalvo}
                className="-mr-2"
              />
            </div>
            {fala && (
              <p
                className={cn(
                  "mt-2 line-clamp-3 text-pretty wrap-break-word",
                  mostra ? "text-corpo" : "pl-[calc(3.5rem+0.75rem)] text-corpo-p",
                )}
              >
                “{fala}”
              </p>
            )}
            {mostra && (
              <button
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onClick={abrir}
                className="toque mt-3 grid h-37 w-full grid-cols-3 gap-1 overflow-hidden rounded-folha"
              >
                {fotos.map((f, k) => (
                  <span key={f.src} className="relative min-w-0 overflow-hidden bg-lona">
                    <img
                      src={f.src}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      onError={aoFalharImagem}
                      className="absolute inset-0 size-full object-cover"
                    />
                    {k === 2 && total > 3 && (
                      <span className="num absolute right-2 bottom-2 rounded-pilula bg-black/60 px-2 py-0.5 text-legenda font-semibold text-white">
                        +{total - 3}
                      </span>
                    )}
                  </span>
                ))}
              </button>
            )}
          </div>
        )
      }}
    </Deslizavel>
  )
}
