import { guardarRascunhoPerguntar, lerRascunhoPerguntar } from "@/src/perguntas/rascunho"
import { PASSOS } from "./conteudo"

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * O título é uma pergunta que a própria Minha Mudança sugeriu, com qualquer
 * bairro ou "casa" no lugar de `{lugar}`.
 */
function ehSugestaoDaMudanca(titulo: string): boolean {
  return PASSOS.some((passo) => {
    const pergunta = passo.pergunta
    if (pergunta === undefined) return false
    const padrao = pergunta.split("{lugar}").map(escaparRegex).join(".+")
    return new RegExp(`^${padrao}$`).test(titulo)
  })
}

/**
 * Abre o fluxo de perguntar com o texto sugerido sem apagar um rascunho que a
 * pessoa já tenha. Só troca o rascunho vazio ou uma sugestão nossa que a
 * pessoa ainda não editou (texto vazio e título igual a uma sugestão); o que
 * a pessoa escreveu nunca é trocado.
 */
export function sugerirPerguntaSemApagarRascunho(
  escopo: string,
  texto: string,
  armazenamento?: Storage | null,
): boolean {
  const atual = lerRascunhoPerguntar(escopo, armazenamento)
  const podeTrocar =
    atual.texto === "" && (atual.titulo === "" || ehSugestaoDaMudanca(atual.titulo))
  if (!podeTrocar) return false
  guardarRascunhoPerguntar(escopo, { titulo: texto, texto: "", topico: "outros" }, armazenamento)
  return true
}
