import { useNavigate } from "@tanstack/react-router"
import type { NegocioDaBusca } from "@/lib/dados/inicio"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { AreaToque, ArteNome, Icon } from "@/src/ds"
import { formaDaCategoria, rotuloDaCategoria } from "@/src/inicio/categorias"

/** Um negócio que pode resolver: abre a página dele, onde está o contato. */
export function LinhaDoNegocio({ negocio }: { negocio: NegocioDaBusca }) {
  const navegar = useNavigate()
  const caminho = caminhoComParametros("negocio", { id: negocio.id })
  if (caminho === null) return null
  return (
    <AreaToque
      onClick={() => void navegar({ href: caminho })}
      className="flex min-h-16 items-center gap-3 py-2"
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
      <Icon name="chevron_right" />
    </AreaToque>
  )
}
