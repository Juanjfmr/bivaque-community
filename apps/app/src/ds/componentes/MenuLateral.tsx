import { type ComponentType, type ReactNode, useLayoutEffect, useRef, useState } from "react"
import { cn } from "../cn"
import { useDisposicao } from "../disposicao"
import { vibrar } from "../tokens/toque"
import { Botao } from "./Botao"
import { Icon, type NomeIcone } from "./Icon"
import type { PropsDoMenuCriar } from "./MenuCriar"

export type ItemDoMenuLateral = Readonly<{ id: string; rotulo: string; icone: NomeIcone }>

export type AcaoDoCriar = Readonly<{
  rotulo: string
  icone: NomeIcone
  aoEscolher: () => void
}>

/**
 * Menu lateral do computador: 6rem com ícone e nome embaixo; de 100rem, 15rem
 * com o nome ao lado. Rola sozinho em janela baixa. O botão Criar abre as
 * ações que a tela passar (as que já existem no app); o MenuCriar entra sob
 * demanda, e falha ao baixá-lo mostra aviso com nova tentativa sem derrubar a tela.
 */
export function MenuLateral({
  abas,
  atual,
  aoTrocar,
  marca,
  nome,
  acoes,
  rotuloCriar = "Criar",
}: {
  abas: readonly ItemDoMenuLateral[]
  atual: string | null
  aoTrocar: (id: string) => void
  marca: ReactNode
  nome: string
  acoes: readonly AcaoDoCriar[]
  rotuloCriar?: string
}) {
  const disposicao = useDisposicao()
  const largo = disposicao.menuEmRem === 15
  const [criando, setCriando] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const [menuDoCriar, setMenuDoCriar] = useState<ComponentType<PropsDoMenuCriar> | null>(null)
  const gatilho = useRef<HTMLButtonElement>(null)
  const classeDoGatilho = cn(
    "toque my-3 flex min-h-14 flex-none items-center justify-center gap-2 rounded-grande bg-primary px-4 text-corpo font-semibold text-primary-foreground",
    largo && "justify-start",
  )
  const abrirCriar = () => {
    setFalhou(false)
    if (menuDoCriar !== null) setCriando(true)
    else
      void import("./MenuCriar")
        .then((modulo) => {
          setMenuDoCriar(() => modulo.default)
          setCriando(true)
        })
        .catch(() => setFalhou(true))
  }
  useLayoutEffect(() => {
    const raiz = document.documentElement.style
    raiz.setProperty("--bv-largura-menu", `${disposicao.menuEmRem}rem`)
    return () => {
      raiz.removeProperty("--bv-largura-menu")
    }
  }, [disposicao.menuEmRem])
  const MenuDoCriar = menuDoCriar

  return (
    <nav
      aria-label="Navegação principal"
      className={cn(
        "fixed inset-y-0 left-0 z-30 flex flex-col overflow-x-hidden overflow-y-auto bg-barra py-4 shadow-[1px_0_0_var(--bv-linha)]",
        largo ? "w-[15rem] items-stretch px-4" : "w-[6rem] items-center px-2",
      )}
    >
      <span className={cn("flex flex-none items-center gap-3", largo && "px-3")}>
        <span className="flex-none">{marca}</span>
        <b className={cn("disp text-titulo-3", largo ? "block" : "sr-only")}>{nome}</b>
      </span>

      {acoes.length > 0 &&
        (criando && MenuDoCriar !== null ? (
          <MenuDoCriar
            acoes={acoes}
            rotuloCriar={rotuloCriar}
            classeDoGatilho={classeDoGatilho}
            largo={largo}
            aoFechar={() => {
              setCriando(false)
              requestAnimationFrame(() => gatilho.current?.focus())
            }}
          />
        ) : (
          <button
            ref={gatilho}
            type="button"
            aria-haspopup="menu"
            className={classeDoGatilho}
            onClick={abrirCriar}
          >
            <Icon name="add" />
            <span className={largo ? undefined : "sr-only"}>{rotuloCriar}</span>
          </button>
        ))}
      {falhou && (
        <div role="alert" className="mt-1 flex flex-none flex-col items-center gap-1 text-center">
          <p className="text-legenda text-fechado">Não abriu.</p>
          <Botao variante="texto" tamanho="p" onClick={abrirCriar}>
            Tentar de novo
          </Botao>
        </div>
      )}

      {abas.map((aba) => {
        const on = aba.id === atual
        return (
          <button
            key={aba.id}
            type="button"
            aria-current={on ? "page" : undefined}
            onClick={() => {
              vibrar(6)
              aoTrocar(aba.id)
            }}
            className={cn(
              "group flex min-h-14 w-full flex-none rounded-grande outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring",
              largo
                ? "flex-row items-center gap-3 rounded-pilula px-4 text-corpo"
                : "flex-col items-center justify-center gap-1 py-2 text-legenda",
              on ? "font-bold text-ceu-foreground" : "font-medium text-foreground",
              largo && (on ? "bg-ceu" : "hover:bg-secondary"),
            )}
          >
            <span
              className={cn(
                "grid h-8 w-14 flex-none place-items-center rounded-pilula transition-colors",
                on ? "bg-ceu" : "group-hover:bg-secondary",
                largo && "w-auto bg-transparent group-hover:bg-transparent",
              )}
            >
              <Icon name={aba.icone} fill={on} />
            </span>
            <span
              className={cn(
                "max-w-full text-center leading-tight wrap-break-word",
                largo && "text-left",
              )}
            >
              {aba.rotulo}
            </span>
          </button>
        )
      })}

      <span className="flex-1" aria-hidden="true" />
    </nav>
  )
}
