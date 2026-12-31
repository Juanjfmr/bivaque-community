import { useParams } from "@tanstack/react-router"
import { useEffect, useRef } from "react"
import type { LugarDaFicha } from "@/lib/dados/lugares"
import { iconeDoLugar, mapaDoLugar, ondeFica, telefoneDoLugar } from "@/src/busca/locais"
import { BarraAcao, BarraVoltar, Botao, Esqueleto, Estado, Icon, usePassou } from "@/src/ds"
import { useLugar } from "@/src/lugares/consulta"
import { useAbrirLugares, usePerguntarSobre, useVoltarPara } from "@/src/lugares/navegacao"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"

/** "2026-12-22" vira "22/12/2026", sem passar por fuso. */
const dia = (data: string) => data.slice(0, 10).split("-").reverse().join("/")

function rede(lugar: LugarDaFicha): string {
  if (lugar.area === "school") return ""
  if (lugar.sus) return "atende pelo SUS"
  return lugar.publica ? "rede pública" : "particular ou sem fins lucrativos"
}

/** A página de um lugar da lista oficial: o que a base diz, a fonte e como falar. */
export function Lugar() {
  const { id = "" } = useParams({ strict: false }) as { id?: string }
  const voltar = useVoltarPara("lugares")
  const abrirLugares = useAbrirLugares()
  const consulta = useLugar(id)
  const [marca, passou] = usePassou(true)
  const lugar = consulta.data?.lugar

  return (
    <div className="-mx-4 -mt-6 min-w-0">
      <div className="mx-auto w-full max-w-2xl">
        <BarraVoltar titulo={lugar?.nome ?? ""} rolado={passou} onVoltar={voltar} />
        {lugar !== undefined ? (
          <Detalhe lugar={lugar} cidade={consulta.data?.cidade ?? ""} marca={marca} />
        ) : consulta.isPending ? (
          <div className="px-4">
            <Esqueleto variante="titulo" className="mb-2" />
            <Esqueleto variante="texto" />
            <Esqueleto variante="cartao" className="mt-4" />
          </div>
        ) : (consulta.error as { status?: unknown }).status === 404 ? (
          <Estado
            tipo="vazio"
            ilustracao="busca"
            titulo="Lugar não encontrado"
            descricao="Ele pode ter saído da lista oficial da sua cidade."
            acao="Ver médicos, hospitais e postos"
            onAcao={() => abrirLugares({ area: "saude" })}
          />
        ) : (
          <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
        )}
      </div>
    </div>
  )
}

function Detalhe({
  lugar,
  cidade,
  marca,
}: {
  lugar: LugarDaFicha
  cidade: string
  marca: React.RefObject<HTMLSpanElement | null>
}) {
  const perguntarSobre = usePerguntarSobre()
  const titulo = useRef<HTMLHeadingElement>(null)
  const telefone = telefoneDoLugar(lugar.telefone)
  const mapa = mapaDoLugar(lugar, cidade)

  useEffect(() => titulo.current?.focus({ preventScroll: true }), [])

  return (
    <>
      <div className="px-4 pb-10">
        <span className="grid size-18 place-items-center rounded-folha bg-ceu text-ceu-foreground">
          <Icon name={iconeDoLugar(lugar)} fill />
        </span>
        <h1
          ref={titulo}
          tabIndex={-1}
          className="disp mt-4 text-titulo-1 leading-9 font-bold wrap-break-word focus-visible:outline-none"
        >
          {lugar.nome}
        </h1>
        <span ref={marca} aria-hidden="true" className="block h-px" />
        <p className="text-corpo text-muted-foreground">
          {[lugar.tipo, rede(lugar)].filter(Boolean).join(", ")}
        </p>
        <div className="mt-6 flex items-start gap-3 rounded-folha bg-secondary p-4 text-secondary-foreground">
          <Icon name="info" className="flex-none text-primary" />
          <p className="min-w-0 text-corpo-p">
            <b className="block text-corpo font-semibold">
              Este lugar ainda não confirmou os dados
            </b>
            Ligue antes de ir. Fonte: {lugar.fonte}, em {dia(lugar.data)}.
          </p>
        </div>

        {lugar.faz.length > 0 && (
          <section className="pt-8">
            <h2 className="disp text-titulo-2 leading-7">
              {lugar.area === "school" ? "Etapas de ensino" : "Especialidades"}
            </h2>
            <ul className="grid gap-2 pt-3">
              {lugar.faz.map((item) => (
                <li key={item} className="flex items-start gap-3 text-corpo">
                  <Icon name="check" className="flex-none text-primary" />
                  <span className="min-w-0 wrap-break-word">{item}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="pt-8">
          <h2 className="disp text-titulo-2 leading-7">Onde fica</h2>
          <div className="flex items-start gap-3 pt-3 text-corpo">
            <Icon name="location_on" className="flex-none text-primary" />
            <div className="min-w-0">
              <p className="wrap-break-word">{ondeFica(lugar, cidade)}</p>
              {mapa !== null && (
                <Botao
                  variante="tonal"
                  icone="map"
                  className="mt-3"
                  onClick={() => window.open(mapa, "_blank", "noopener,noreferrer")}
                >
                  Abrir no Maps
                </Botao>
              )}
            </div>
          </div>
          <p className="flex items-start gap-3 pt-3 text-corpo">
            <Icon name="smartphone" className="flex-none text-primary" />
            {telefone === null ? (
              "Telefone não informado"
            ) : (
              <span className="min-w-0">
                <span className="num block">{telefone.visivel}</span>
                <span className="block text-corpo-p text-muted-foreground">
                  Número da lista oficial, não verificado
                </span>
              </span>
            )}
          </p>
        </section>
      </div>

      <BarraAcao rotulo="Falar sobre o lugar">
        <div className="grid min-w-0 flex-1 gap-1">
          {telefone !== null && (
            <Botao cheio icone="smartphone" onClick={() => window.location.assign(telefone.href)}>
              Ligar
            </Botao>
          )}
          <Botao
            variante={telefone === null ? "principal" : "texto"}
            icone="forum"
            cheio
            onClick={() => perguntarSobre(`Alguém conhece ${lugar.nome}?`)}
          >
            Perguntar às famílias
          </Botao>
        </div>
      </BarraAcao>
    </>
  )
}
