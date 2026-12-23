import { useEffect, useRef } from "react"
import type { Mensagem } from "@/lib/dados/conversas"
import { deveAcompanhar, pertoDoFim } from "@/src/conversas/rolagem"
import { Botao, Icon, Menu, useDisposicao } from "@/src/ds"

function horaDaMensagem(iso: string): string {
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return ""
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

function BolhaDaLinha({
  mensagem,
  avisada,
  aoDenunciar,
}: {
  mensagem: Mensagem
  avisada: boolean
  aoDenunciar: (mensagem: Mensagem) => void
}) {
  const hora = horaDaMensagem(mensagem.criadaEm)
  if (mensagem.minha) {
    return (
      <li
        data-mensagem={mensagem.id}
        className="ml-auto flex max-w-[85%] min-w-0 flex-col items-end"
      >
        <div className="rounded-folha bg-secondary px-3 py-2 text-secondary-foreground">
          <p className="text-corpo leading-6 whitespace-pre-wrap wrap-break-word">
            {mensagem.conteudo}
          </p>
          {hora !== "" && (
            <time
              dateTime={mensagem.criadaEm}
              className="num mt-1 block text-right text-legenda text-muted-foreground"
            >
              {hora}
            </time>
          )}
        </div>
      </li>
    )
  }
  return (
    <li data-mensagem={mensagem.id} className="mr-auto flex max-w-[85%] min-w-0 items-end gap-1">
      <div className="min-w-0 rounded-folha bg-card px-3 py-2 shadow-[inset_0_0_0_1px_var(--bv-linha)]">
        <p className="text-corpo leading-6 whitespace-pre-wrap wrap-break-word">
          {mensagem.conteudo}
        </p>
        {hora !== "" && (
          <time
            dateTime={mensagem.criadaEm}
            className="num mt-1 block text-right text-legenda text-muted-foreground"
          >
            {hora}
          </time>
        )}
      </div>
      <Menu
        rotulo="Opções da mensagem"
        avisado={avisada}
        itens={[
          {
            icone: "flag",
            rotulo: "Denunciar mensagem",
            aoEscolher: () => aoDenunciar(mensagem),
          },
        ]}
      />
    </li>
  )
}

/**
 * O histórico de mensagens. Ao chegar mensagem nova a rolagem só desce se a
 * pessoa já estava no fim (ou foi ela quem escreveu); quem está lendo as
 * antigas continua exatamente onde estava. Mensagens anteriores entram acima e
 * a posição de leitura é preservada.
 */
export function Mensagens({
  mensagens,
  temAnteriores,
  carregandoAnteriores,
  erroAnteriores,
  aoCarregarAnteriores,
  aoDenunciar,
  avisadas,
}: {
  mensagens: readonly Mensagem[]
  temAnteriores: boolean
  carregandoAnteriores: boolean
  erroAnteriores: string
  aoCarregarAnteriores: () => void
  aoDenunciar: (mensagem: Mensagem) => void
  avisadas: ReadonlySet<string>
}) {
  const raiz = useRef<HTMLDivElement>(null)
  const caixa = useRef<HTMLElement | null>(null)
  const perto = useRef(true)
  const { umaColuna } = useDisposicao()
  const emColuna = !umaColuna
  const anterior = useRef<{
    altura: number
    primeiro: string | null
    ultimo: string | null
  } | null>(null)

  useEffect(() => {
    const encontrada =
      (emColuna ? raiz.current?.closest("[data-rolagem-conversa]") : null) ??
      raiz.current?.closest("main")
    if (!(encontrada instanceof HTMLElement)) return
    caixa.current = encontrada
    const aoRolar = () => {
      perto.current = pertoDoFim(encontrada)
    }
    aoRolar()
    encontrada.addEventListener("scroll", aoRolar, { passive: true })
    return () => encontrada.removeEventListener("scroll", aoRolar)
  }, [emColuna])

  // Quando o assunto ou o histórico crescem acima (carregamento tardio), quem
  // estava acompanhando o fim continua no fim; quem subiu para ler as antigas
  // não é puxado de volta.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reobserva quando a área de rolagem muda de coluna para a página
  useEffect(() => {
    const area = caixa.current
    const conteudo = area?.firstElementChild
    if (area === null || area === undefined || !(conteudo instanceof HTMLElement)) return
    if (typeof ResizeObserver === "undefined") return
    const observador = new ResizeObserver(() => {
      if (perto.current && anterior.current !== null) area.scrollTop = area.scrollHeight
    })
    observador.observe(conteudo)
    return () => observador.disconnect()
  }, [emColuna])

  useEffect(() => {
    const area = caixa.current
    if (area === null) return
    const primeiro = mensagens[0]?.id ?? null
    const ultimo = mensagens.at(-1) ?? null
    const anteriorId = anterior.current?.ultimo ?? null
    if (anterior.current === null) {
      // Abrir a conversa sempre começa na mensagem mais nova, sem restaurar
      // posição antiga do histórico.
      area.scrollTop = area.scrollHeight
    } else if (primeiro !== null && anterior.current.primeiro === null) {
      // A primeira página chegou: a conversa abre no fim, na mensagem nova.
      area.scrollTop = area.scrollHeight
    } else if (anterior.current.primeiro !== null && primeiro !== anterior.current.primeiro) {
      // Mensagens antigas entraram acima: preserva o que a pessoa estava lendo.
      area.scrollTop += area.scrollHeight - anterior.current.altura
    } else if (ultimo !== null && ultimo.id !== anteriorId) {
      if (deveAcompanhar(perto.current, ultimo.minha)) area.scrollTop = area.scrollHeight
    }
    anterior.current = {
      altura: area.scrollHeight,
      primeiro,
      ultimo: ultimo?.id ?? null,
    }
    perto.current = pertoDoFim(area)
  }, [mensagens])

  return (
    <div ref={raiz} className="min-w-0 px-4 pt-3">
      {temAnteriores && (
        <div className="pb-3">
          {erroAnteriores !== "" && (
            <p role="alert" className="pb-2 text-center text-corpo-p text-fechado">
              {erroAnteriores}
            </p>
          )}
          <Botao
            variante="texto"
            cheio
            carregando={carregandoAnteriores}
            textoCarregando="Carregando"
            onClick={aoCarregarAnteriores}
          >
            Ver mensagens anteriores
          </Botao>
        </div>
      )}
      {mensagens.length === 0 ? (
        <div className="rounded-folha bg-card px-4 py-6 text-center">
          <p className="text-corpo text-muted-foreground">
            Nenhuma mensagem ainda. Escreva a primeira para começar.
          </p>
        </div>
      ) : (
        <ol aria-label="Mensagens" className="grid min-w-0 content-start gap-2">
          {mensagens.map((mensagem) => (
            <BolhaDaLinha
              key={mensagem.id}
              mensagem={mensagem}
              avisada={avisadas.has(mensagem.id)}
              aoDenunciar={aoDenunciar}
            />
          ))}
        </ol>
      )}
      {erroAnteriores !== "" && !temAnteriores && (
        <p role="alert" className="flex items-center gap-1 pt-2 text-corpo-p text-fechado">
          <Icon name="error" className="text-subtitulo" />
          {erroAnteriores}
        </p>
      )}
    </div>
  )
}
