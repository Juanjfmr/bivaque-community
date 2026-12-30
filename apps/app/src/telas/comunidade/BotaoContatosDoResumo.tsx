import { useRouter } from "@tanstack/react-router"
import { useEffect } from "react"
import { Botao } from "@/src/ds/componentes/Botao"
import { juntarNegocios, useNegocios } from "@/src/negocios/consulta"
import { filtrarNegocios, lerFiltrosDeNegocios } from "@/src/negocios/filtros"

/**
 * Leva a Negócios no recorte que o resumo aponta. O número sai da mesma lista e
 * do mesmo filtro da tela de destino, então os dois nunca discordam. Sem lista
 * completa ou sem contato, não há botão.
 */
export function BotaoContatosDoResumo({
  categoria,
  termo,
}: Readonly<{ categoria: string; termo: string | null }>) {
  const router = useRouter()
  const consulta = useNegocios(categoria)
  const { hasNextPage, isFetching, isError, fetchNextPage } = consulta

  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) void fetchNextPage()
  }, [hasNextPage, isFetching, isError, fetchNextPage])

  const juntada = consulta.data ? juntarNegocios(consulta.data.pages) : null
  if (juntada === null || hasNextPage) return null
  const busca = { categoria, ...(termo ? { q: termo } : {}) }
  const total = filtrarNegocios(juntada.negocios, lerFiltrosDeNegocios(busca)).length
  if (total === 0) return null

  return (
    <div className="pt-2">
      <Botao
        variante="contorno"
        icone="storefront"
        onClick={() => void router.navigate({ to: "/negocios", search: busca } as never)}
      >
        {total === 1 ? "Ver o contato" : `Ver os ${total} contatos`}
      </Botao>
    </div>
  )
}
