import { cn } from "../cn"
import { Botao } from "./Botao"
import { BotaoNome } from "./BotaoNome"

const LIMITE_DE_PONTOS = 6

/** A pergunta de outra família em destaque, na largura toda da tela. Sem resposta, deixa passar para a próxima. */
export function MuralPergunta({
  titulo,
  detalhe,
  autor,
  rotulo,
  respostas = 0,
  posicao,
  onOutra,
  onConheco,
  onVer,
  className,
}: {
  titulo: string
  /** quem perguntou e há quanto tempo, quando a tela souber */
  detalhe?: string | undefined
  /** quem perguntou, com o perfil para abrir: vira um botão próprio antes do detalhe */
  autor?: { nome: string; onAbrir: () => void } | undefined
  rotulo: string
  respostas?: number
  /** em qual das que esperam a pessoa está; `temMais` quando a lista ainda não veio inteira */
  posicao?: { atual: number; total: number; temMais?: boolean } | undefined
  onOutra?: () => void
  onConheco: () => void
  onVer: () => void
  className?: string
}) {
  return (
    <section
      aria-label={rotulo}
      className={cn("bg-noite px-4 py-6 text-noite-foreground", className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-corpo-p">
        <p className="font-semibold text-ceu">{rotulo}</p>
        {posicao && (
          <p className="num flex items-center gap-2" aria-live="polite">
            <span className="opacity-75">
              {posicao.atual} de {posicao.total}
              {posicao.temMais ? " ou mais" : ""}
            </span>
            {posicao.total <= LIMITE_DE_PONTOS && (
              <span className="flex gap-1" aria-hidden="true">
                {Array.from({ length: posicao.total }, (_, i) => (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: pontos fixos
                    key={i}
                    className={cn(
                      "size-1.5 rounded-pilula bg-ceu",
                      i + 1 !== posicao.atual && "opacity-35",
                    )}
                  />
                ))}
              </span>
            )}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onVer}
        className="toque mt-2 block w-full rounded-grande text-left focus-visible:outline-ceu"
      >
        <h2 className="disp text-titulo-1 leading-9 font-bold text-balance wrap-break-word">
          {titulo}
        </h2>
        {detalhe && !autor && <span className="mt-2 block text-corpo-p opacity-75">{detalhe}</span>}
      </button>
      {autor && (
        <p className="-mb-3 flex flex-wrap items-center gap-x-2 text-corpo-p">
          <BotaoNome
            nome={autor.nome}
            onClick={autor.onAbrir}
            className="text-noite-foreground focus-visible:outline-ceu"
          />
          {detalhe && <span className="opacity-75">{detalhe}</span>}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        <Botao variante="ceu" icone="handshake" onClick={onConheco}>
          Eu conheço alguém
        </Botao>
        {posicao && onOutra ? (
          <Botao variante="texto" className="text-noite-foreground" onClick={onOutra}>
            Não conheço
          </Botao>
        ) : (
          <Botao variante="texto" className="text-noite-foreground" onClick={onVer}>
            {respostas === 0
              ? "Ver a pergunta"
              : respostas === 1
                ? "Ver a resposta"
                : `Ver ${respostas} respostas`}
          </Botao>
        )}
      </div>
    </section>
  )
}
