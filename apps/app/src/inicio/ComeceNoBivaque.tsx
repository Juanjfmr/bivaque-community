"use client"

import { useEffect, useState } from "react"

import { BotaoDeIcone } from "@/components/bivaque/botao"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { EstadoDeErro } from "@/components/bivaque/estado-vazio"
import { Icone } from "@/components/bivaque/icone"
import { lerPreferenciasDeAviso } from "@/lib/dados/avisos"
import { lerContaDoNegocio } from "@/lib/dados/prestador"
import { lerPerfil } from "@/lib/dados/voce"
import { useNavegacao } from "@/lib/navegacao/react"
import { dispensado, gravarDispensa, progressoDoComeco } from "@/src/inicio/progresso"

const ITENS = [
  ["foto", "Foto", "voce"],
  ["familia", "Família", "voce"],
  ["negocio", "Meu negócio", "meu-negocio"],
  ["avisos", "Avisos", "avisos"],
  ["grupos", "Mais grupos", "comunidade"],
] as const

export function ComeceNoBivaque() {
  const navegacao = useNavegacao()
  const [rodada, setRodada] = useState(0)
  const [estado, setEstado] = useState<ReturnType<typeof progressoDoComeco> | null>(null)
  const [erro, setErro] = useState(false)
  const [oculto, setOculto] = useState(dispensado)

  // biome-ignore lint/correctness/useExhaustiveDependencies: a rodada força nova leitura no retry e ao retornar
  useEffect(() => {
    const controle = new AbortController()
    setEstado(null)
    setErro(false)
    void Promise.all([
      lerPerfil({ signal: controle.signal }),
      lerContaDoNegocio({ signal: controle.signal }),
      lerPreferenciasDeAviso({ signal: controle.signal }),
    ])
      .then(([perfil, negocio, preferencias]) => {
        if (!controle.signal.aborted) {
          setEstado(
            progressoDoComeco({
              grupos: perfil.contagens.grupos > 0,
              // Convite pendente não prova vínculo familiar aceito. A fonte real
              // de membro aceito ainda não existe no contrato do app.
              familia: false,
              negocio: negocio.temFicha,
              // Preferências gravadas no servidor, não avisos não lidos.
              avisos: preferencias.channels.some((canal) => canal.enabled),
              // Sem fonte de foto própria nem ação de upload em apps/app.
              foto: false,
            }),
          )
        }
      })
      .catch(() => {
        if (!controle.signal.aborted) setErro(true)
      })
    return () => controle.abort()
  }, [rodada])

  if (oculto || estado?.feitos === 5) return null

  return (
    <section aria-labelledby="comece-no-bivaque" className="rounded-2xl bg-(--surface-low) p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 id="comece-no-bivaque" className="text-base font-semibold">
          Comece no Bivaque: {estado === null ? "—" : `${estado.feitos} de 5`}
        </h2>
        <BotaoDeIcone
          rotulo="Dispensar Comece no Bivaque"
          nome="close"
          onClick={() => {
            gravarDispensa()
            setOculto(true)
          }}
        />
      </div>
      {estado === null ? (
        erro ? (
          <EstadoDeErro aoTentar={() => setRodada((atual) => atual + 1)} />
        ) : (
          <div role="status" aria-label="Carregando seu progresso" aria-busy="true">
            <EsqueletoDeLista linhas={5} />
          </div>
        )
      ) : (
        <ul className="mt-2 grid gap-1">
          {ITENS.map(([id, rotulo, rota]) => {
            const feito = estado.itens[id]
            return (
              <li key={id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-(--surface)"
                  onClick={() => void navegacao.irPara(rota)}
                >
                  <Icone
                    nome={feito ? "check_circle" : "chevron_right"}
                    className="size-5 shrink-0 text-(--primary)"
                  />
                  <span className={feito ? "text-(--on-surface-variant)" : "font-medium"}>
                    {rotulo}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
