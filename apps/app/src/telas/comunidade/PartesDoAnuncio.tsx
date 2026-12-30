import { useNavigate } from "@tanstack/react-router"
import { useRef, useState } from "react"
import type { AnuncioDetalhado } from "@/lib/dados/mercado"
import { type AcaoDoSituacao, acoesDoDono, rotuloDaAcaoDeVenda } from "@/src/desapegos/anuncio"
import { alertaDeGolpe } from "@/src/desapegos/golpe"
import {
  Botao,
  BotaoIcone,
  Folha,
  FolhaCabecalho,
  FotoDesapego,
  Icon,
  LinhaEscolha,
  type NomeIcone,
  Pedido,
} from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { useAvatarDaConta } from "@/src/voce/consulta"
import { dispensar, foiDispensado } from "@/src/voce/dispensados"

/** As fotos do anúncio, uma por tela, com a conta de quantas são. */
export function FotosDoAnuncio({
  fotos,
  titulo,
  comSetas,
}: {
  fotos: readonly string[]
  titulo: string
  /** no computador não há dedo para deslizar */
  comSetas: boolean
}) {
  const trilho = useRef<HTMLElement>(null)
  const [atual, setAtual] = useState(0)
  const forma = "block aspect-4/3 max-h-[55dvh] w-full bg-card"
  if (fotos.length < 2) {
    return (
      <span className={forma}>
        <FotoDesapego fotos={[...fotos]} titulo={titulo} />
      </span>
    )
  }
  const irPara = (indice: number) => {
    const caixa = trilho.current
    const destino = Math.max(0, Math.min(fotos.length - 1, indice))
    if (caixa !== null) caixa.scrollLeft = destino * caixa.clientWidth
  }
  return (
    <div className="relative">
      <section
        ref={trilho}
        aria-label={`${fotos.length} fotos`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a área que rola precisa aceitar o teclado
        tabIndex={0}
        onScroll={(evento) => {
          const caixa = evento.currentTarget
          if (caixa.clientWidth > 0) setAtual(Math.round(caixa.scrollLeft / caixa.clientWidth))
        }}
        className="sem-barra flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain -outline-offset-4"
      >
        {fotos.map((foto, indice) => (
          <span key={foto} className="w-full flex-none snap-center">
            <span className={forma}>
              <FotoDesapego fotos={[foto]} titulo={`${titulo}, foto ${indice + 1}`} />
            </span>
          </span>
        ))}
      </section>
      {comSetas && (
        <>
          <BotaoIcone
            variante="sobreFoto"
            tamanho="p"
            icone="chevron_left"
            rotulo="Foto anterior"
            aria-disabled={atual === 0 || undefined}
            onClick={() => irPara(atual - 1)}
            className="absolute top-1/2 left-2 -translate-y-1/2 aria-disabled:opacity-40"
          />
          <BotaoIcone
            variante="sobreFoto"
            tamanho="p"
            icone="chevron_right"
            rotulo="Próxima foto"
            aria-disabled={atual === fotos.length - 1 || undefined}
            onClick={() => irPara(atual + 1)}
            className="absolute top-1/2 right-2 -translate-y-1/2 aria-disabled:opacity-40"
          />
        </>
      )}
      <span className="num pointer-events-none absolute right-4 bottom-3 rounded-pilula bg-background px-3 py-1 text-corpo-p font-semibold">
        {atual + 1} de {fotos.length}
      </span>
    </div>
  )
}

/** O cuidado antes do dinheiro, e a porta para avisar a moderação. */
export function CuidadoComGolpe({
  anuncio,
  avisado,
  avisar,
}: {
  anuncio: AnuncioDetalhado
  avisado: boolean
  avisar: () => void
}) {
  const alerta = alertaDeGolpe(anuncio)
  if (alerta === null) return null
  return (
    <section
      aria-label="Cuidado com golpe"
      className="rounded-folha bg-secondary p-4 text-secondary-foreground"
    >
      <h2 className="flex items-center gap-2 text-subtitulo">
        <Icon name="verified_user" className="text-primary" />
        <span className="min-w-0">{alerta.titulo}</span>
      </h2>
      <p className="mt-1 text-corpo-p">{alerta.texto}</p>
      {!anuncio.meu &&
        (avisado ? (
          <p className="mt-2 text-corpo-p font-semibold">
            Você enviou um aviso sobre este anúncio.
          </p>
        ) : (
          <Botao variante="texto" tamanho="p" icone="flag" className="mt-1 -ml-3" onClick={avisar}>
            Algo está estranho? Avise a gente
          </Botao>
        ))}
    </section>
  )
}

const ACOES: Readonly<
  Record<AcaoDoSituacao, Readonly<{ icone: NomeIcone; titulo: string; texto: string }>>
> = {
  pause: { icone: "schedule", titulo: "Pausar anúncio", texto: "Sai da lista até você reativar." },
  reactivate: { icone: "play_arrow", titulo: "Reativar anúncio", texto: "Volta para a lista." },
  sell: { icone: "check_circle", titulo: "", texto: "Sai da lista como encerrado." },
}

/** O que o dono pode fazer com o próprio anúncio. */
export function FolhaGerenciarAnuncio({
  aberta,
  onFechar,
  anuncio,
  ocupada,
  editar,
  executar,
  excluir,
}: {
  aberta: boolean
  onFechar: () => void
  anuncio: AnuncioDetalhado
  ocupada: boolean
  editar: () => void
  executar: (acao: AcaoDoSituacao) => void
  excluir: () => void
}) {
  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho titulo="Gerenciar anúncio" descricao={anuncio.titulo} />
        <div className="divide-y divide-linha px-2">
          <LinhaEscolha
            icone="edit"
            titulo="Editar anúncio"
            descricao="Fotos, preço, prazo e retirada."
            onClick={editar}
          />
          {acoesDoDono(anuncio.status).map((acao) => (
            <LinhaEscolha
              key={acao}
              icone={ACOES[acao].icone}
              titulo={acao === "sell" ? rotuloDaAcaoDeVenda(anuncio) : ACOES[acao].titulo}
              descricao={ACOES[acao].texto}
              disabled={ocupada}
              onClick={() => executar(acao)}
            />
          ))}
          <LinhaEscolha
            icone="delete"
            titulo="Excluir anúncio"
            descricao="Sai para todo mundo, com as fotos."
            disabled={ocupada}
            onClick={excluir}
          />
        </div>
      </div>
    </Folha>
  )
}

/** Quem anuncia e ainda não tem foto: um convite só, que aceita um não. */
export function ConviteDaFoto() {
  const navegar = useNavigate()
  const escopo = escopoDaConta()
  const avatar = useAvatarDaConta()
  const [recusado, setRecusado] = useState(() => foiDispensado(escopo, "foto"))
  return (
    <Pedido
      visivel={avatar.data?.temFoto === false && !recusado}
      icone="account_circle"
      titulo="Ajude quem vai buscar a reconhecer você"
      texto="Sua foto aparece no perfil. É opcional, e dá para tirar quando quiser."
      acao="Colocar minha foto"
      onAcao={() => void navegar({ href: "/voce?opcao=editar" })}
      onDepois={() => {
        dispensar(escopo, "foto")
        setRecusado(true)
      }}
    />
  )
}
