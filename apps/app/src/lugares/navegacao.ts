import { useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import { type FiltrosDeLugares, parametrosDosLugares } from "@/lib/dados/lugares"
import { caminhoComParametros, type NomeDeRota } from "@/lib/navegacao/rotas"
import { guardarRolagem } from "@/src/navegacao/rolagem"
import { irParaPerguntar } from "@/src/perguntas/navegacao"
import { sugerirTituloDaPergunta } from "@/src/perguntas/rascunho"
import { escopoDaConta } from "@/src/sessao/cache"

export const FILTROS_VAZIOS: FiltrosDeLugares = {
  q: "",
  area: "",
  faz: "",
  bairro: "",
  publica: false,
}

/** Lê o endereço como texto cru; área desconhecida e texto comprido demais ficam de fora. */
export function filtrosDaUrl(busca: string): FiltrosDeLugares {
  const parametros = new URLSearchParams(busca)
  const ler = (chave: string, teto: number) => (parametros.get(chave) ?? "").slice(0, teto)
  const area = parametros.get("area")
  return {
    q: ler("q", 100),
    area: area === "saude" || area === "escolas" ? area : "",
    faz: ler("faz", 80),
    bairro: ler("bairro", 80),
    publica: parametros.get("publica") === "1",
  }
}

export function caminhoDosLugares(filtros: Partial<FiltrosDeLugares>): string {
  const busca = parametrosDosLugares({ ...FILTROS_VAZIOS, ...filtros }).toString()
  return `${caminhoComParametros("lugares") ?? "/"}${busca === "" ? "" : `?${busca}`}`
}

/** Abre a lista do começo: a rolagem da visita anterior não vale para outra procura. */
export function useAbrirLugares() {
  const navegar = useNavigate()
  return (filtros: Partial<FiltrosDeLugares>) => {
    const destino = caminhoDosLugares(filtros)
    guardarRolagem(destino.split("?")[0] ?? destino, 0)
    void navegar({ href: destino })
  }
}

/** Volta por onde a pessoa veio; aberta direto pelo endereço, vai à tela de cima. */
export function useVoltarPara(pai: Extract<NomeDeRota, "busca" | "lugares">) {
  const router = useRouter()
  const navegar = useNavigate()
  return () => {
    if (router.history.canGoBack()) router.history.back()
    else void navegar({ href: pai === "lugares" ? caminhoDosLugares({ area: "saude" }) : "/busca" })
  }
}

export function usePerguntarSobre() {
  const navegar = useNavigate()
  const { pathname, searchStr } = useLocation()
  return (titulo: string) => {
    sugerirTituloDaPergunta(escopoDaConta(), titulo)
    void irParaPerguntar({ navegar, origem: `${pathname}${searchStr}` })
  }
}
