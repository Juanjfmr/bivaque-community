import { Outlet, useLocation, useNavigate } from "@tanstack/react-router"
import { useCallback, useEffect, useLayoutEffect, useRef } from "react"
import { BarraNav } from "@/src/ds"
import { ABAS_PRINCIPAIS, abaDoCaminho } from "@/src/navegacao/abas"
import { guardarRolagem, lerRolagem, rolagemQueCabe } from "@/src/navegacao/rolagem"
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
  const abaAtual = abaDoCaminho(localizacao.pathname)

  const aplicarRolagem = useCallback(() => {
    const caixa = area.current
    const alvo = alvoDaRolagem.current
    if (caixa === null || alvo === null) return
    // Conteúdo ainda mais baixo que o alvo: aplica o que cabe e solta a
    // restauração para não prender a gravação da rolagem nem pular depois.
    caixa.scrollTop = rolagemQueCabe(alvo, caixa.scrollHeight, caixa.clientHeight)
    alvoDaRolagem.current = null
    restaurando.current = false
  }, [])

  useLayoutEffect(() => {
    restaurando.current = true
    alvoDaRolagem.current = lerRolagem(localizacao.pathname)
    aplicarRolagem()
  }, [localizacao.pathname, aplicarRolagem])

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
    <div className="h-full lg:pl-[var(--bv-largura-barra,7rem)]">
      <main
        ref={area}
        onScroll={(evento) => {
          if (restaurando.current) return
          guardarRolagem(localizacao.pathname, evento.currentTarget.scrollTop)
        }}
        className="h-full overflow-y-auto overscroll-contain"
      >
        <div
          ref={conteudo}
          className="mx-auto grid w-full max-w-5xl gap-8 px-4 pt-6 pb-[calc(var(--bv-altura-barra,5rem)+1rem)] lg:grid-cols-[minmax(0,1fr)_20rem] lg:pb-10"
        >
          <div className="min-w-0 max-w-2xl">
            <GuardaDeAba rota={rotaDaGuarda(localizacao.pathname)}>
              <Outlet />
            </GuardaDeAba>
          </div>
          <aside aria-hidden="true" className="hidden min-w-0 lg:block" />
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
  )
}
