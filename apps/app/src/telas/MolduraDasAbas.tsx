import { useIsFetching } from "@tanstack/react-query"
import { Outlet, useLocation, useNavigate, useRouterState } from "@tanstack/react-router"
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef } from "react"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import { type AcaoDoCriar, BarraNav, ProvedorDeAvisos, useDisposicao } from "@/src/ds"
import { cn } from "@/src/ds/cn"
import {
  ABAS_PRINCIPAIS,
  ACOES_DE_CRIAR,
  abaDoCaminho,
  temColunasProprias,
} from "@/src/navegacao/abas"
import {
  campoDeBuscaFocavel,
  elementoDaBusca,
  estaDigitando,
  estaOcupado,
  teclaDeBusca,
} from "@/src/navegacao/atalhos"
import {
  aposMedirRolagem,
  gestoInterrompeRolagem,
  guardarRolagem,
  lerRolagem,
} from "@/src/navegacao/rolagem"
import { rotaDaGuarda } from "@/src/sessao/guarda"
import { GuardaDeAba } from "./GuardaDeAba"

/* a marca carrega em separado: não pesa na abertura do app */
// Só o computador tem o menu lateral: o celular não paga por ele na abertura.
const MenuLateral = lazy(() =>
  import("@/src/ds/componentes/MenuLateral").then((modulo) => ({ default: modulo.MenuLateral })),
)

const Marca = lazy(() =>
  import("@/src/ds/componentes/Selo").then((modulo) => ({ default: modulo.SeloB })),
)

/** Moldura das quatro abas: menu lateral no computador, barra no celular, rolagem própria por aba e leitura confortável. */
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
  const disposicao = useDisposicao()
  const emColunas = disposicao.nivel >= 1 && temColunasProprias(localizacao.pathname)
  const acoesDeCriar: AcaoDoCriar[] = ACOES_DE_CRIAR.flatMap((acao) => {
    const rota = rotaPorNome(acao.nome)
    if (rota === undefined) return []
    return [
      {
        rotulo: acao.rotulo,
        icone: acao.icone,
        aoEscolher: () => void navegar({ href: rota.caminho }),
      },
    ]
  })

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

  // A "/" foca a busca da tela; sem campo, vai direto à Busca, que abre com o cursor no campo.
  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      const permitida = teclaDeBusca({
        key: evento.key,
        ctrlKey: evento.ctrlKey,
        metaKey: evento.metaKey,
        altKey: evento.altKey,
        digitando: estaDigitando(evento.target),
        ocupado: estaOcupado(document),
      })
      if (!permitida) return
      evento.preventDefault()
      const campo = campoDeBuscaFocavel(elementoDaBusca(document))
      if (campo !== null) {
        campo.focus()
        return
      }
      void navegar({ href: "/busca" })
    }
    window.addEventListener("keydown", aoTeclar)
    return () => window.removeEventListener("keydown", aoTeclar)
  }, [navegar])

  const aoTrocar = (id: string) => {
    const destino = ABAS_PRINCIPAIS.find((item) => item.aba === id)
    if (destino === undefined) return
    if (destino.aba === abaAtual) {
      if (emColunas) {
        for (const lista of document.querySelectorAll<HTMLElement>("[data-rolagem-lista]")) {
          lista.scrollTop = 0
        }
        return
      }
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
      <div className={cn("h-full", disposicao.nivel >= 1 && "pl-[var(--bv-largura-menu,6rem)]")}>
        {disposicao.nivel >= 1 && (
          <Suspense fallback={null}>
            <MenuLateral
              abas={ABAS_PRINCIPAIS.map((item) => ({
                id: item.aba,
                icone: item.icone,
                rotulo: item.rotulo,
              }))}
              atual={abaAtual}
              aoTrocar={aoTrocar}
              marca={
                <Suspense fallback={<span className="block size-10" aria-hidden="true" />}>
                  <Marca className="size-10" />
                </Suspense>
              }
              nome="Bivaque"
              acoes={acoesDeCriar}
            />
          </Suspense>
        )}
        <main
          ref={area}
          onScroll={(evento) => {
            if (restaurando.current || emColunas) return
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
          className={cn(
            "h-full overscroll-contain",
            emColunas ? "overflow-hidden" : "overflow-y-auto",
          )}
        >
          <div
            ref={conteudo}
            className={cn(
              "mx-auto grid w-full max-w-5xl gap-8 px-4 pt-6 pb-[calc(var(--bv-altura-barra,5rem)+1rem)]",
              disposicao.nivel >= 1 && "max-w-none pb-10",
              emColunas && "h-full min-h-0 grid-rows-[minmax(0,1fr)] gap-0 p-0",
            )}
          >
            <div className={cn("min-w-0", emColunas && "h-full min-h-0")}>
              <GuardaDeAba rota={rotaDaGuarda(localizacao.pathname)}>
                <Outlet />
              </GuardaDeAba>
            </div>
          </div>
        </main>
        {disposicao.nivel === 0 && (
          <BarraNav
            abas={ABAS_PRINCIPAIS.map((item) => ({
              id: item.aba,
              icone: item.icone,
              rotulo: item.rotulo,
            }))}
            atual={abaAtual}
            aoTrocar={aoTrocar}
          />
        )}
      </div>
    </ProvedorDeAvisos>
  )
}
