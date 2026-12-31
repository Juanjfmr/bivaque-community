import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { lerNegocios } from "@/lib/dados/negocios"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { Botao, Esqueleto } from "@/src/ds"
import { type PassoDaMudanca, TEXTOS_DA_MUDANCA } from "@/src/mudanca/conteudo"
import { resolverPergunta } from "@/src/mudanca/regras"
import { sugerirPerguntaSemApagarRascunho } from "@/src/mudanca/sugestao"
import { useRegistrarChamada } from "@/src/negocios/chamada"
import { useNegocio } from "@/src/negocios/consulta"
import { contatosDaFicha } from "@/src/negocios/contato"
import { daVilaPrimeiro } from "@/src/negocios/vila"

/**
 * O que resolve um passo: negócios reais da cidade pela categoria que a API
 * aceita (só quando há resultado; nada inventado), a pergunta às famílias com
 * o texto sugerido e o caminho para ver todos os negócios da categoria.
 */
export function ResolvePasso({
  passo,
  bairro,
  escopo,
}: {
  passo: PassoDaMudanca
  bairro: string | null
  escopo: string
}) {
  const navegar = useNavigate() as unknown as (opcoes: {
    href: string
    state?: (anterior: unknown) => Record<string, unknown>
  }) => unknown
  const categoria = passo.categoria
  const lista = useQuery({
    queryKey: ["mudanca", "negocios", escopo, categoria ?? ""],
    queryFn: ({ signal }) =>
      lerNegocios({
        signal,
        ...(categoria !== undefined ? { categoria } : {}),
      }),
    enabled: categoria !== undefined,
    retry: false,
    staleTime: 60_000,
  })
  const primeiro =
    categoria === undefined ? undefined : daVilaPrimeiro(lista.data?.negocios ?? [])[0]
  const ficha = useNegocio(primeiro?.id ?? "")
  const registrarChamada = useRegistrarChamada()
  const contato = ficha.data === undefined ? undefined : contatosDaFicha(ficha.data)[0]

  const abrirNegocio = (id: string) => {
    const caminho = caminhoComParametros("negocio", { id })
    if (caminho !== null) void navegar({ href: caminho })
  }

  const perguntar = () => {
    const pergunta = passo.pergunta
    if (pergunta === undefined) return
    const texto = resolverPergunta(pergunta, bairro)
    sugerirPerguntaSemApagarRascunho(escopo, texto)
    const caminho = caminhoComParametros("perguntar")
    if (caminho === null) return
    void navegar({
      href: caminho,
      state: (anterior: unknown) => Object.assign({}, anterior, { origem: "/mudanca" }),
    })
  }

  return (
    <div className="grid gap-2 pt-2">
      {categoria !== undefined && lista.isPending && <Esqueleto variante="linha" />}
      {categoria !== undefined && lista.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-folha bg-card p-3 shadow-[inset_0_0_0_1px_var(--bv-linha)]"
        >
          <p className="min-w-0 text-corpo-p text-fechado">{TEXTOS_DA_MUDANCA.erroNegocios}</p>
          <Botao variante="texto" tamanho="p" onClick={() => void lista.refetch()}>
            {TEXTOS_DA_MUDANCA.tentarDeNovo}
          </Botao>
        </div>
      )}
      {categoria !== undefined && lista.data !== undefined && primeiro === undefined && (
        <p className="text-corpo-p text-muted-foreground">{TEXTOS_DA_MUDANCA.semNegocios}</p>
      )}
      {categoria !== undefined && primeiro !== undefined && (
        <div className="grid gap-2 rounded-folha bg-card p-3 shadow-[inset_0_0_0_1px_var(--bv-linha)]">
          <b className="min-w-0 text-corpo font-semibold wrap-break-word">{primeiro.nome}</b>
          <p className="text-corpo-p text-muted-foreground">{primeiro.categoriaNome}</p>
          <div className="flex flex-wrap gap-2">
            {contato !== undefined && (
              <Botao
                icone={contato.tipo === "whatsapp" ? "chat" : "smartphone"}
                onClick={() => {
                  registrarChamada(primeiro.id)
                  window.location.assign(contato.href)
                }}
              >
                {contato.rotulo}
              </Botao>
            )}
            <Botao
              variante={contato === undefined ? undefined : "tonal"}
              icone="storefront"
              onClick={() => abrirNegocio(primeiro.id)}
            >
              {TEXTOS_DA_MUDANCA.abrirPagina}
            </Botao>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {categoria !== undefined && lista.data !== undefined && lista.data.negocios.length > 0 && (
          <Botao
            variante="tonal"
            onClick={() => {
              const caminho = caminhoComParametros("negocios")
              if (caminho !== null) {
                void navegar({ href: `${caminho}?categoria=${encodeURIComponent(categoria)}` })
              }
            }}
          >
            {TEXTOS_DA_MUDANCA.verTodos}
          </Botao>
        )}
        {passo.pergunta !== undefined && (
          <Botao variante="tonal" icone="forum" onClick={perguntar}>
            {TEXTOS_DA_MUDANCA.perguntarAsFamilias}
          </Botao>
        )}
      </div>
    </div>
  )
}
