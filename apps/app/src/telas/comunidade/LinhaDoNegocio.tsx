import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { AreaToque, ArteNome, BotaoIcone, Icon } from "@/src/ds"
import { formaDaCategoria, rotuloDaCategoria } from "@/src/inicio/categorias"
import { useRegistrarChamada } from "@/src/negocios/chamada"
import { useNegocio } from "@/src/negocios/consulta"
import { contatosDaFicha } from "@/src/negocios/contato"

export type NegocioDaLinha = Readonly<{
  id: string
  nome: string
  categoria: string
  bairro?: string | null
}>

/** Um negócio em linha. Sem `aoEscolher`, abre a página dele; `acao` fica ao lado do toque. */
export function LinhaDoNegocio({
  negocio,
  aoEscolher,
  acao,
  fim = <Icon name="chevron_right" />,
}: {
  negocio: NegocioDaLinha
  aoEscolher?: () => void
  acao?: ReactNode
  fim?: ReactNode
}) {
  const navegar = useNavigate()
  const caminho = caminhoComParametros("negocio", { id: negocio.id })
  if (caminho === null) return null
  return (
    <div className="flex items-center gap-2">
      <AreaToque
        onClick={aoEscolher ?? (() => void navegar({ href: caminho }))}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2"
      >
        <span className="block size-12 flex-none overflow-hidden rounded-medio">
          <ArteNome
            id={negocio.id}
            nome={negocio.nome}
            forma={formaDaCategoria(negocio.categoria)}
            mini
          />
        </span>
        <span className="min-w-0 flex-1">
          <b className="line-clamp-2 text-corpo-p font-semibold">{negocio.nome}</b>
          <span className="block text-corpo-p">
            {[rotuloDaCategoria(negocio.categoria), negocio.bairro].filter(Boolean).join(", ")}
          </span>
        </span>
        {acao === undefined && fim}
      </AreaToque>
      {acao}
    </div>
  )
}

/**
 * A linha com o botão de chamar. O telefone vem da página do negócio, que só o
 * devolve a quem pode ver; sem celular público, a linha fica só com a página.
 */
export function LinhaParaChamar({ negocio }: { negocio: NegocioDaLinha }) {
  const ficha = useNegocio(negocio.id)
  const registrarChamada = useRegistrarChamada()
  const contato =
    ficha.data === undefined
      ? undefined
      : contatosDaFicha(ficha.data).find((item) => item.tipo === "whatsapp")
  if (contato === undefined) return <LinhaDoNegocio negocio={negocio} />
  return (
    <LinhaDoNegocio
      negocio={negocio}
      acao={
        <BotaoIcone
          variante="principal"
          icone="chat"
          preenchido
          rotulo={`Chamar ${negocio.nome} no WhatsApp`}
          onClick={() => {
            registrarChamada(negocio.id)
            window.open(contato.href, "_blank", "noopener,noreferrer")
          }}
        />
      }
    />
  )
}
