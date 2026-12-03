import { useEffect, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { Campo } from "@/components/bivaque/campos"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  type DecisaoDaIndicacao,
  decidirIndicacao,
  lerIndicacaoDoLink,
  type PreviaDaIndicacao,
} from "@/lib/dados/indicacoes"
import { Nota } from "@/src/pecas/pecas"
import { FalhaDaLeitura } from "./FalhaDaLeitura"
import { MENSAGEM_DO_TELEFONE, mensagemDoLink, telefoneValido } from "./formularioDeIndicacao"

/**
 * O link da indicação, aberto pelo PRÓPRIO profissional (V1-004). Fica na entrada do app
 * (`/app/entrar?indicacao=…`).
 *
 * Abrir o link só mostra a prévia (com o telefone mascarado), quantas vezes for: nada é decidido.
 * Recusar é um botão e vale sem conta. ACEITAR exige entrar com o e-mail (código) numa conta que
 * não seja a de quem indicou e confirmar o número inteiro: o número que ele digitar é o que a
 * cidade vê. Link vencido, já respondido, desconhecido ou de quem indicou cai na mesma frase.
 */

const TEXTO_FINAL: Readonly<Record<DecisaoDaIndicacao, string>> = {
  aceita:
    "Pronto. A sua ficha está no Bivaque com o nome, a área e o telefone que você confirmou. Para retirar quando quiser, abra a ficha e toque em “Retirar minha ficha”.",
  recusada:
    "Tudo certo. Apagamos o nome e o telefone que recebemos. Você não aparece para ninguém.",
}

export function ConfirmarIndicacao({
  token,
  aoEntrar,
}: {
  readonly token: string
  /** Leva a pessoa à entrada por e-mail e a devolve a este link, já com sessão. */
  readonly aoEntrar: () => void
}) {
  const [previa, setPrevia] = useState<PreviaDaIndicacao | null>(null)
  const [semLink, setSemLink] = useState(false)
  const [erro, setErro] = useState<unknown>(null)
  const [rodada, setRodada] = useState(0)
  const [enviando, setEnviando] = useState(false)
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [precisaEntrar, setPrecisaEntrar] = useState(false)
  const [telefone, setTelefone] = useState("")
  const [erroDoTelefone, setErroDoTelefone] = useState<string | null>(null)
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
    setMensagem(null)
    setPrecisaEntrar(false)
    if (escolha === "aceitar") {
      if (!telefoneValido(telefone)) {
        setErroDoTelefone(MENSAGEM_DO_TELEFONE)
        return
      }
      setErroDoTelefone(null)
    }
    setEnviando(true)
    try {
      setDecisao(await decidirIndicacao(token, escolha, escolha === "aceitar" ? telefone : null))
    } catch (falha: unknown) {
      if (falha instanceof FalhaDaApi && falha.status === 404) setSemLink(true)
      else if (falha instanceof FalhaDaApi && falha.status === 401) setPrecisaEntrar(true)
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
            Este link não vale mais. Ele pode ter expirado, já ter sido respondido ou não poder ser
            aceito por esta conta.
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
              <b data-campo="categoria-indicada">{previa.categoriaNome}</b>, com o telefone{" "}
              <b data-campo="telefone-mascarado">{previa.telefoneMascarado}</b>.
            </p>
            <p className="text-sm">
              Se você aceitar, o nome, a área e o telefone que você confirmar ficam visíveis para os
              membros de {previa.cidade}. Se recusar, apagamos tudo o que recebemos. Abrir este link
              não decide nada.
            </p>
            <p className="text-[13px] text-(--on-surface-variant)">
              Para aceitar, você entra com um código enviado ao seu e-mail, e a conta que aceita
              fica registrada na ficha. Depois, você pode retirar a ficha quando quiser pelo botão
              “Retirar minha ficha”, dentro dela.
            </p>
            <Campo
              id="indicacao-telefone-confirmado"
              rotulo="Confirme o seu telefone com DDD"
              valor={telefone}
              aoMudar={setTelefone}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={24}
              placeholder="(92) 99999-0000"
              aria-invalid={erroDoTelefone !== null}
              nota={
                erroDoTelefone ??
                "Digite o número inteiro. Se o indicado estiver errado, o que você digitar é o que vale."
              }
            />
            {precisaEntrar ? (
              <Nota>
                Para aceitar, entre com o seu e-mail. Você volta a este link e confirma de novo.
              </Nota>
            ) : null}
            {mensagem === null ? null : (
              <p role="alert" className="text-sm text-(--destructive)">
                {mensagem}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {precisaEntrar ? (
                <Botao data-acao="entrar-para-aceitar" onClick={aoEntrar}>
                  Entrar com e-mail
                </Botao>
              ) : (
                <Botao
                  data-acao="aceitar-indicacao"
                  disabled={enviando}
                  onClick={() => void responder("aceitar")}
                >
                  {enviando ? "Enviando…" : "Aceitar e aparecer"}
                </Botao>
              )}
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
