import { useIsFetching } from "@tanstack/react-query"
import { Outlet, useLocation, useNavigate, useRouterState } from "@tanstack/react-router"
import { useCallback, useEffect, useLayoutEffect, useRef } from "react"
import { BarraNav, ProvedorDeAvisos } from "@/src/ds"
import { ABAS_PRINCIPAIS, abaDoCaminho } from "@/src/navegacao/abas"
import {
  aposMedirRolagem,
  gestoInterrompeRolagem,
  guardarRolagem,
  lerRolagem,
} from "@/src/navegacao/rolagem"
import { rotaDaGuarda } from "@/src/sessao/guarda"
import { GuardaDeAba } from "./GuardaDeAba"

/** Moldura das quatro abas: barra de navegação, rolagem própria por aba e leitura confortável. */
export function MolduraDasAbas() {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const area = useRef<HTMLElement>(null)
  const conteudo = useRef<HTMLDivElement>(null)
  const alvoDaRolagem = useRef<number | null>(null)
  const restaurando = useRef(false)
  const buscando = useIsFetching() > 0
  const rotaCarregando = useRouterState({
    select: (estado) => estado.status === "pending" || estado.isLoading,
  })
  const emCarregamento = buscando || rotaCarregando
  const carregandoRef = useRef(emCarregamento)
  carregandoRef.current = emCarregamento
  const abaAtual = abaDoCaminho(localizacao.pathname)

  const aplicarRolagem = useCallback(() => {
    const caixa = area.current
    const alvo = alvoDaRolagem.current
    if (caixa === null || alvo === null) return
    const medida = aposMedirRolagem(
      alvo,
      caixa.scrollHeight,
      caixa.clientHeight,
      carregandoRef.current,
    )
    caixa.scrollTop = medida.topo
    alvoDaRolagem.current = medida.alvo
    restaurando.current = medida.restaurando
  }, [])

  const interromperRolagem = useCallback(() => {
    if (alvoDaRolagem.current === null) return
    alvoDaRolagem.current = null
    restaurando.current = false
  }, [])

  useLayoutEffect(() => {
    restaurando.current = true
    alvoDaRolagem.current = lerRolagem(localizacao.pathname)
    aplicarRolagem()
  }, [localizacao.pathname, aplicarRolagem])

  useEffect(() => {
    if (emCarregamento) return
    aplicarRolagem()
  }, [emCarregamento, aplicarRolagem])

  useEffect(() => {
    const miolo = conteudo.current
    if (miolo === null) return
    const observador = new ResizeObserver(aplicarRolagem)
    observador.observe(miolo)
    return () => observador.disconnect()
  }, [aplicarRolagem])

  const aoTrocar = (id: string) => {
    const destino = ABAS_PRINCIPAIS.find((item) => item.aba === id)
    if (destino === undefined) return
    if (destino.aba === abaAtual) {
      guardarRolagem(localizacao.pathname, 0)
      alvoDaRolagem.current = null
      restaurando.current = false
      area.current?.scrollTo({ top: 0 })
      return
    }
    guardarRolagem(localizacao.pathname, area.current?.scrollTop ?? 0)
    restaurando.current = true
    void navegar({ href: destino.caminho })
  }

  return (
    <ProvedorDeAvisos>
      <div className="h-full lg:pl-[var(--bv-largura-barra,7rem)]">
        <main
          ref={area}
          onScroll={(evento) => {
            if (restaurando.current) return
            guardarRolagem(localizacao.pathname, evento.currentTarget.scrollTop)
          }}
          onWheel={interromperRolagem}
          onTouchMove={interromperRolagem}
          onPointerDown={(evento) => {
            if (gestoInterrompeRolagem("ponteiro") && evento.target === evento.currentTarget) {
              interromperRolagem()
            }
          }}
          onKeyDown={(evento) => {
            if (gestoInterrompeRolagem("tecla", evento.key)) interromperRolagem()
          }}
          className="h-full overflow-y-auto overscroll-contain"
        >
          <div
            ref={conteudo}
            className="mx-auto grid w-full max-w-5xl gap-8 px-4 pt-6 pb-[calc(var(--bv-altura-barra,5rem)+1rem)] lg:pb-10"
          >
            <div className="min-w-0">
              <GuardaDeAba rota={rotaDaGuarda(localizacao.pathname)}>
                <Outlet />
              </GuardaDeAba>
            </div>
          </div>
        </main>
        <BarraNav
          abas={ABAS_PRINCIPAIS.map((item) => ({
            id: item.aba,
            icone: item.icone,
            rotulo: item.rotulo,
          }))}
          atual={abaAtual}
          aoTrocar={aoTrocar}
        />
      </div>
    </ProvedorDeAvisos>
  )
}
