import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { rotaPorNome } from "@/lib/navegacao/rotas"
import { FabMenu } from "@/src/ds"
import { ACOES_DE_CRIAR, type NomeDeCriar } from "@/src/navegacao/abas"
import { estadoComOrigem } from "@/src/perguntas/navegacao"
import { useVerificacaoDaConta } from "@/src/voce/consulta"

const TEXTO_DE_CRIAR: Record<NomeDeCriar, string> = {
  perguntar: "As famílias da cidade respondem",
  "sugerir-negocio": "Alguém que você chamaria de novo",
  anunciar: "Venda ou doe o que não usa mais",
  "meu-negocio": "Apareça quando alguém precisar",
}

export type PropsDoCriar = {
  /** no Explorar o botão já nasce pequeno e sai da frente quando a lista desce */
  discreto?: boolean
}

/** O miolo do Criar; entra sob demanda por `CriarFlutuante`. */
export default function CriarNoCelular({ discreto = false }: PropsDoCriar) {
  const navegar = useNavigate()
  const localizacao = useLocation()
  const nivel = useVerificacaoDaConta().data?.nivel
  const raiz = useRef<HTMLDivElement>(null)
  const [aberto, setAberto] = useState(false)
  const [descendo, setDescendo] = useState(false)
  const [cobriria, setCobriria] = useState(false)

  useEffect(() => {
    const caixa = raiz.current?.closest("main")
    if (caixa === null || caixa === undefined) return
    let ultimo = caixa.scrollTop
    /* em tela baixa o botão cobriria o último atalho do Explorar: só entra ao rolar */
    const conferirAltura = () => setCobriria(caixa.clientHeight < 760 && caixa.scrollTop < 120)
    const aoRolar = () => {
      conferirAltura()
      const topo = caixa.scrollTop
      if (Math.abs(topo - ultimo) <= 24) return
      setDescendo(topo > ultimo && topo > 80)
      ultimo = topo
    }
    conferirAltura()
    caixa.addEventListener("scroll", aoRolar, { passive: true })
    window.addEventListener("resize", conferirAltura)
    return () => {
      caixa.removeEventListener("scroll", aoRolar)
      window.removeEventListener("resize", conferirAltura)
    }
  }, [])

  const opcoes = ACOES_DE_CRIAR.flatMap((acao) => {
    const rota = rotaPorNome(acao.nome)
    if (rota === undefined) return []
    const trancada = acao.nome === "anunciar" && nivel === 1
    return [
      {
        icone: acao.icone,
        titulo: acao.rotulo,
        texto: trancada ? "Falta confirmar que você é militar" : TEXTO_DE_CRIAR[acao.nome],
        trancada,
        onEscolher: () =>
          void navegar({
            href: rota.caminho,
            state: (anterior: unknown) =>
              estadoComOrigem(anterior, localizacao.pathname + localizacao.searchStr),
          }),
      },
    ]
  })

  return (
    <div ref={raiz} className="pointer-events-none h-20">
      <div className="fixed right-4 bottom-[calc(var(--bv-altura-barra,5rem)+1rem)] z-30">
        <FabMenu
          aberto={aberto}
          aoMudar={setAberto}
          opcoes={opcoes}
          mini={discreto || descendo}
          oculto={discreto && (cobriria || descendo)}
          className="pointer-events-auto"
        />
      </div>
    </div>
  )
}
