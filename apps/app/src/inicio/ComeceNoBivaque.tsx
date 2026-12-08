"use client"

import { useEffect, useState } from "react"

import { BotaoDeIcone } from "@/components/bivaque/botao"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { EstadoDeErro } from "@/components/bivaque/estado-vazio"
import { Icone } from "@/components/bivaque/icone"
import { lerEstadoDasPreferencias } from "@/lib/dados/avisos"
import { lerContaDoNegocio } from "@/lib/dados/prestador"
import { type AvatarDaConta, lerAvatar, lerFamilia, lerPerfil } from "@/lib/dados/voce"
import { useNavegacao } from "@/lib/navegacao/react"
import { FolhaDeFoto } from "@/src/inicio/FolhaDeFoto"
import { dispensado, gravarDispensa, progressoDoComeco } from "@/src/inicio/progresso"

const ITENS = [
  ["foto", "Foto"],
  ["familia", "Família"],
  ["negocio", "Meu negócio"],
  ["avisos", "Avisos"],
  ["grupos", "Mais grupos"],
] as const

export function ComeceNoBivaque() {
  const navegacao = useNavegacao()
  const [rodada, setRodada] = useState(0)
  const [estado, setEstado] = useState<ReturnType<typeof progressoDoComeco> | null>(null)
  const [avatar, setAvatar] = useState<AvatarDaConta>({ temFoto: false, url: null })
  const [erro, setErro] = useState(false)
  const [oculto, setOculto] = useState(dispensado)
  const [folhaDeFoto, setFolhaDeFoto] = useState(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: a rodada força nova leitura no retry e ao retornar
  useEffect(() => {
    const controle = new AbortController()
    setEstado(null)
    setErro(false)
    void Promise.all([
      lerAvatar({ signal: controle.signal }),
      lerFamilia({ signal: controle.signal }),
      lerPerfil({ signal: controle.signal }),
      lerContaDoNegocio({ signal: controle.signal }),
      lerEstadoDasPreferencias({ signal: controle.signal }),
    ])
      .then(([foto, familia, perfil, negocio, avisos]) => {
        if (controle.signal.aborted) return
        setAvatar(foto)
        setEstado(
          progressoDoComeco({
            foto: foto.temFoto,
            familia: familia.vinculoAceito,
            negocio: negocio.temFicha,
            avisos: avisos.configurado,
            grupos: perfil.contagens.grupos > 0,
          }),
        )
      })
      .catch(() => {
        if (!controle.signal.aborted) setErro(true)
      })
    return () => controle.abort()
  }, [rodada])

  if (oculto || estado?.feitos === 5) return null

  const irParaSecao = (id: "familia" | "avisos-preferencias") => {
    void navegacao.irPara("voce").then(() => {
      window.location.hash = `#${id}`
      document.getElementById(id)?.scrollIntoView({ block: "start" })
    })
  }

  const ativar = (id: (typeof ITENS)[number][0]) => {
    if (id === "foto") {
      setFolhaDeFoto(true)
      return
    }
    if (id === "familia") return irParaSecao("familia")
    if (id === "avisos") return irParaSecao("avisos-preferencias")
    if (id === "negocio") return void navegacao.irPara("meu-negocio")
    return void navegacao.irPara("comunidade")
  }

  return (
    <section
      aria-labelledby="comece-no-bivaque"
      className="rounded-2xl bg-(--surface-lowest) p-4 shadow-[0_6px_18px_var(--shadow-soft)] ring-1 ring-(--outline-variant)"
    >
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
          {ITENS.map(([id, rotulo]) => {
            const feito = estado.itens[id]
            return (
              <li key={id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-(--surface)"
                  onClick={() => ativar(id)}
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
      <FolhaDeFoto
        aberto={folhaDeFoto}
        avatar={avatar}
        aoFechar={() => {
          setFolhaDeFoto(false)
          setRodada((atual) => atual + 1)
        }}
        aoAlterado={() => setRodada((atual) => atual + 1)}
      />
    </section>
  )
}
