import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { type AnuncioDaLista, mudarSituacao, renovarAnuncio } from "@/lib/dados/mercado"
import { rotuloDeData } from "@/lib/formato"
import {
  type MomentoDoJaVendeu,
  momentoDoJaVendeu,
  rotuloDaAcaoDeVenda,
  textoDaAcaoConcluida,
} from "@/src/desapegos/anuncio"
import { mensagemDaFalha } from "@/src/desapegos/estado"
import { atualizarSituacaoNoCache } from "@/src/desapegos/situacao"
import { Botao, Icon, useAvisos } from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"

function explicacao(momento: MomentoDoJaVendeu): string {
  if (momento.caso === "saiu") {
    return "O prazo terminou e o anúncio saiu da lista. Ninguém mais vai chamar por engano."
  }
  if (momento.caso === "acaba") return `O anúncio sai da lista em ${rotuloDeData(momento.ate)}.`
  return `Faz ${momento.dias} dias que está na lista. Se já foi, tire para ninguém chamar por engano.`
}

/** "Já vendeu?": o app pergunta ao dono quando o prazo acaba ou o anúncio fica parado. */
export function JaVendeu({
  anuncio,
  comTitulo = false,
  className,
}: {
  anuncio: AnuncioDaLista
  /** na lista, o título do anúncio entra na pergunta */
  comTitulo?: boolean
  className?: string
}) {
  const escopo = escopoDaConta()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const montado = useRef(true)
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "situacao", anuncio.id))).current
  const [ocupado, setOcupado] = useState<"foi" | "tenho" | null>(null)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const momento = momentoDoJaVendeu(anuncio)
  if (momento === null) return null
  const verbo = anuncio.precoCents === 0 ? "doou" : "vendeu"

  const responder = (qual: "foi" | "tenho", acao: () => Promise<string>) => {
    if (guarda.ocupado()) return
    setOcupado(qual)
    void guarda.executar(acao).then(async (resultado) => {
      if (resultado.tipo === "ignorado") return
      if (resultado.tipo === "falha") {
        avisar({ texto: mensagemDaFalha(resultado.falha, "renovar"), tipo: "erro" })
      } else {
        avisar({ texto: resultado.valor })
        // O cartão só some quando a leitura nova confirma; até lá os botões ficam ocupados.
        await cliente.invalidateQueries({ queryKey: ["desapegos", escopo] })
      }
      if (montado.current) setOcupado(null)
    })
  }
  const jaFoi = () =>
    responder("foi", async () => {
      const status = await mudarSituacao(anuncio.id, "sell")
      atualizarSituacaoNoCache(cliente, escopo, anuncio.id, status, anuncio.precoCents)
      return textoDaAcaoConcluida("sell", anuncio.precoCents)
    })
  const aindaTenho = () =>
    responder("tenho", async () => {
      const { naListaAte, renovado } = await renovarAnuncio(anuncio.id)
      if (!renovado || naListaAte === null) return "Continua na lista"
      const ate = rotuloDeData(naListaAte)
      return momento.caso === "saiu" ? `De volta à lista até ${ate}` : `Fica na lista até ${ate}`
    })

  return (
    <section
      aria-label={`Já ${verbo}?`}
      className={cn("rounded-folha bg-secondary p-4 text-secondary-foreground", className)}
    >
      <h2 className="flex items-start gap-2 text-subtitulo">
        <Icon name="event" className="flex-none text-primary" />
        <span className="min-w-0 wrap-break-word">
          {comTitulo ? `${anuncio.titulo}: já ${verbo}?` : `Já ${verbo}?`}
        </span>
      </h2>
      <p className="mt-1 text-corpo-p">{explicacao(momento)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Botao carregando={ocupado === "foi"} disabled={ocupado !== null} onClick={jaFoi}>
          {rotuloDaAcaoDeVenda(anuncio)}
        </Botao>
        <Botao
          variante="texto"
          carregando={ocupado === "tenho"}
          disabled={ocupado !== null}
          onClick={aindaTenho}
        >
          {momento.caso === "parado" ? "Ainda tenho" : "Ainda não, renovar"}
        </Botao>
      </div>
    </section>
  )
}
