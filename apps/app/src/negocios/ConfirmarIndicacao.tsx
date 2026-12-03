import { useEffect, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  type DecisaoDaIndicacao,
  decidirIndicacao,
  lerIndicacaoDoLink,
  type PreviaDaIndicacao,
} from "@/lib/dados/indicacoes"
import { FalhaDaLeitura } from "./FalhaDaLeitura"
import { mensagemDoLink } from "./formularioDeIndicacao"

/**
 * O link da indicação, aberto pelo PRÓPRIO profissional (V1-004). Fica na entrada do app
 * (`/app/entrar?indicacao=…`) e não pede conta.
 *
 * Abrir o link só mostra a prévia, quantas vezes for: nada é decidido. Aceitar ou recusar é um
 * botão, e cada um é um POST. Link vencido, já respondido ou desconhecido cai na mesma frase.
 */

const TEXTO_FINAL: Readonly<Record<DecisaoDaIndicacao, string>> = {
  aceita: "Pronto. Você aparece para a cidade com o nome, a área e o telefone que recebemos.",
  recusada:
    "Tudo certo. Apagamos o nome e o telefone que recebemos. Você não aparece para ninguém.",
}

export function ConfirmarIndicacao({ token }: { readonly token: string }) {
  const [previa, setPrevia] = useState<PreviaDaIndicacao | null>(null)
  const [semLink, setSemLink] = useState(false)
  const [erro, setErro] = useState<unknown>(null)
  const [rodada, setRodada] = useState(0)
  const [enviando, setEnviando] = useState(false)
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [decisao, setDecisao] = useState<DecisaoDaIndicacao | null>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada é o pedido de tentar de novo
  useEffect(() => {
    const leitura = new AbortController()
    setErro(null)
    setSemLink(false)
    void lerIndicacaoDoLink(token, { signal: leitura.signal })
      .then((lida) => {
        if (!leitura.signal.aborted) setPrevia(lida)
      })
      .catch((falha: unknown) => {
        if (leitura.signal.aborted) return
        if (falha instanceof FalhaDaApi && falha.status === 404) setSemLink(true)
        else setErro(falha)
      })
    return () => leitura.abort()
  }, [token, rodada])

  async function responder(escolha: "aceitar" | "recusar") {
    if (enviando) return
    setEnviando(true)
    setMensagem(null)
    try {
      setDecisao(await decidirIndicacao(token, escolha))
    } catch (falha: unknown) {
      if (falha instanceof FalhaDaApi && falha.status === 404) setSemLink(true)
      else setMensagem(mensagemDoLink(falha))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="pc f01 mx-auto grid min-h-svh w-full max-w-xl content-center gap-4 px-4 py-10">
      <section data-tela="confirmar-indicacao" className="grid gap-3">
        <header className="grid gap-1">
          <p className="text-[13px] font-medium text-(--primary)">Bivaque</p>
          <h1 className="text-2xl font-semibold tracking-tight">Você foi indicado</h1>
        </header>

        {decisao !== null ? (
          <p role="status" data-resultado={decisao} className="text-sm">
            {TEXTO_FINAL[decisao]}
          </p>
        ) : semLink ? (
          <p data-estado="sem-link" className="text-sm">
            Este link não vale mais. Ele pode ter expirado ou já ter sido respondido.
          </p>
        ) : erro !== null ? (
          <FalhaDaLeitura falha={erro} aoTentar={() => setRodada((atual) => atual + 1)} />
        ) : previa === null ? (
          <EsqueletoDeLista linhas={2} />
        ) : (
          <div className="grid gap-3">
            <p className="text-sm">
              Um membro da comunidade de {previa.cidade} indicou{" "}
              <b data-campo="nome-indicado">{previa.nome}</b> em{" "}
              <b data-campo="categoria-indicada">{previa.categoriaNome}</b>.
            </p>
            <p className="text-sm">
              Se você aceitar, o nome, a área e o telefone que ele informou ficam visíveis para os
              membros de {previa.cidade}. Se recusar, apagamos tudo o que recebemos. Abrir este link
              não decide nada.
            </p>
            {mensagem === null ? null : (
              <p role="alert" className="text-sm text-(--destructive)">
                {mensagem}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Botao
                data-acao="aceitar-indicacao"
                disabled={enviando}
                onClick={() => void responder("aceitar")}
              >
                {enviando ? "Enviando…" : "Aceitar e aparecer"}
              </Botao>
              <Botao
                tom="contornado"
                data-acao="recusar-indicacao"
                disabled={enviando}
                onClick={() => void responder("recusar")}
              >
                Recusar e apagar meus dados
              </Botao>
            </div>
          </div>
        )}
      </section>
    </main>
  )
}
