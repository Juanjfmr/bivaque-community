import { useLocation, useNavigate } from "@tanstack/react-router"
import { caminhoDosNegociosDoGrupo } from "@/lib/navegacao/grupos"
import { caminhoComParametros, type NomeDeRota } from "@/lib/navegacao/rotas"
import { caminhoDaBusca } from "@/src/busca/termo-url"

/** Navega para uma rota do catálogo, nunca por caminho escrito à mão. */
export function useIrPara() {
  const navegar = useNavigate()
  return (nome: NomeDeRota, parametros?: Readonly<Record<string, string>>) => {
    const caminho = caminhoComParametros(nome, parametros)
    if (caminho !== null) void navegar({ href: caminho })
  }
}

/** Abre a Busca pelo catálogo, já com o termo aceito quando houver. */
export function useAbrirBusca() {
  const navegar = useNavigate()
  const localizacao = useLocation()
  return (termo = "") => {
    const caminho = caminhoDaBusca(termo)
    if (caminho === "") return
    void navegar({
      href: caminho,
      state: (anterior) => Object.assign({}, anterior, { origem: localizacao.pathname }),
    })
  }
}

/** Abre a aba Negócios já no grupo do catálogo Explorar, pelo endereço de função. */
export function useAbrirGrupoDeNegocios() {
  const navegar = useNavigate()
  return (grupoId: string) => {
    const caminho = caminhoDosNegociosDoGrupo(grupoId)
    if (caminho !== null) void navegar({ href: caminho })
  }
}
