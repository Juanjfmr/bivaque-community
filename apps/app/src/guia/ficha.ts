import type { VerbeteDoGuia } from "@/lib/dados/guia"
import { estadoDaFalha } from "./falha"

export type TelaDoVerbete =
  | Readonly<{ tipo: "id-invalido" }>
  | Readonly<{ tipo: "indisponivel" }>
  | Readonly<{ tipo: "carregando" }>
  | Readonly<{ tipo: "sem-conexao" }>
  | Readonly<{ tipo: "falha"; erro: unknown }>
  | Readonly<{ tipo: "verbete"; verbete: VerbeteDoGuia; aviso: unknown | null }>

/** `?sugestao=1` só abre a folha quando a referência aceita sugestão. */
export function podeAbrirAtualizacao(abertaNoEndereco: boolean, podeSugerir: boolean): boolean {
  return abertaNoEndereco && podeSugerir
}

/** Referência de outra cidade que já estava salva pode ser removida dos salvos. */
export function podeRemoverDosSalvos(verbete: VerbeteDoGuia): boolean {
  return !verbete.podeSalvar && verbete.entrada.salvo
}

/**
 * Só 404/403/401 tiram o verbete quando já existe dado em cache; outra falha
 * mantém a referência montada e só avisa, para o que foi digitado não se perder.
 */
export function telaDoVerbete(opcoes: {
  idValido: boolean
  data: VerbeteDoGuia | undefined
  isError: boolean
  error: unknown
  fetchStatus: string
}): TelaDoVerbete {
  if (!opcoes.idValido) return { tipo: "id-invalido" }
  if (opcoes.isError) {
    const estado = estadoDaFalha(opcoes.error)
    const trocaTela = estado === "indisponivel" || estado === "sem-permissao"
    if (opcoes.data !== undefined && !trocaTela) {
      return { tipo: "verbete", verbete: opcoes.data, aviso: opcoes.error }
    }
    if (estado === "indisponivel") return { tipo: "indisponivel" }
    return { tipo: "falha", erro: opcoes.error }
  }
  if (opcoes.data !== undefined) return { tipo: "verbete", verbete: opcoes.data, aviso: null }
  if (opcoes.fetchStatus === "paused") return { tipo: "sem-conexao" }
  return { tipo: "carregando" }
}
