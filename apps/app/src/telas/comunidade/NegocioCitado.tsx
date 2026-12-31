import { useNavigate } from "@tanstack/react-router"
import type { NegocioDaResposta } from "@/lib/dados/perguntas"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { AreaToque, ArteNome, Botao, Icon } from "@/src/ds"
import { formaDaCategoria, rotuloDaCategoria } from "@/src/inicio/categorias"
import { linkParaMandarNegocio } from "@/src/perguntas/negocioDaResposta"
import { VILA_DE_MANAUS } from "@/src/voce/vila-militar"

const CAIXA = "mt-2 rounded-grande bg-background p-2 shadow-[inset_0_0_0_1px_var(--bv-linha)]"

/** O negócio que a resposta indica: abre a página dele, onde está o contato. */
export function NegocioCitado({ negocio }: { negocio: NegocioDaResposta }) {
  const navegar = useNavigate()
  const id = negocio.id
  const caminho = id === null ? null : caminhoComParametros("negocio", { id })
  if (id === null || caminho === null) {
    return (
      <p className={`${CAIXA} px-4 py-3 text-corpo-p text-muted-foreground`}>
        Este negócio não está mais disponível.
      </p>
    )
  }
  const link = linkParaMandarNegocio({ ...negocio, id })
  return (
    <>
      <AreaToque
        onClick={() => void navegar({ href: caminho })}
        className={`${CAIXA} flex min-h-16 items-center gap-3`}
      >
        <span className="block size-12 flex-none overflow-hidden rounded-medio">
          <ArteNome id={id} nome={negocio.nome} forma={formaDaCategoria(negocio.categoria)} mini />
        </span>
        <span className="min-w-0 flex-1">
          <b className="line-clamp-2 text-corpo-p font-semibold">{negocio.nome}</b>
          <span className="block text-legenda text-muted-foreground">
            {rotuloDaCategoria(negocio.categoria)}
          </span>
          {negocio.vila !== undefined && (
            <span className="block text-legenda font-semibold text-primary">
              {negocio.vila === "mora" ? `Na ${VILA_DE_MANAUS}` : "Entrega na vila"}
            </span>
          )}
        </span>
        <Icon name="chevron_right" className="text-muted-foreground" />
      </AreaToque>
      {link !== null && (
        <Botao
          variante="texto"
          tamanho="p"
          icone="share"
          className="mt-1"
          onClick={() => window.open(link, "_blank", "noopener,noreferrer")}
        >
          Mandar no WhatsApp
        </Botao>
      )}
    </>
  )
}
