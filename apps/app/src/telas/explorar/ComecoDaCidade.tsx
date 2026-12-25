import { useState } from "react"
import { AreaDeTexto, Botao, Campo, LinhaTarefa, Lista } from "@/src/ds"

/* Cidade sem conteúdo: em vez de listas vazias, o que esta família pode começar. */
export function ComecoDaCidade({
  cidade,
  perguntar,
  indicar,
}: {
  cidade: string
  perguntar: () => void
  indicar: () => void
}) {
  const [copiar, setCopiar] = useState<"" | "copiado" | "manual">("")
  const convite = `O Bivaque abriu em ${cidade}. É onde as famílias de militares indicam serviços de confiança umas às outras. Entra e ajuda a começar? https://www.bivaque.app`
  const copiarConvite = async () => {
    try {
      await navigator.clipboard.writeText(convite)
      setCopiar("copiado")
    } catch {
      setCopiar("manual")
    }
  }
  const convidar = async () => {
    if (!navigator.share) return copiarConvite()
    try {
      await navigator.share({ text: convite })
    } catch (erro) {
      if (!(erro instanceof DOMException && erro.name === "AbortError")) await copiarConvite()
    }
  }
  return (
    <div className="min-w-0">
      <section
        aria-label={`${cidade} está começando`}
        className="bg-noite px-4 py-6 text-noite-foreground"
      >
        <p className="text-corpo-p font-semibold text-ceu">{cidade} está começando</p>
        <h2 className="disp mt-2 text-balance text-titulo-1 leading-9 font-bold wrap-break-word">
          A primeira pergunta daqui pode ser a sua
        </h2>
        <p className="mt-3 text-corpo opacity-80">
          O Bivaque acabou de abrir na cidade. Ainda não há perguntas nem negócios.
        </p>
        <Botao variante="ceu" icone="forum" className="mt-6" onClick={perguntar}>
          Fazer a primeira pergunta
        </Botao>
      </section>
      <section aria-label="Ajude a cidade a começar" className="pt-6">
        <h2 className="disp px-4 text-titulo-3">Ajude a cidade a começar</h2>
        <Lista variante="soltas" className="pt-1">
          <LinhaTarefa
            icone="storefront"
            titulo="Indicar um negócio de confiança"
            texto="Quem você chamaria de novo?"
            onClick={indicar}
          />
          <LinhaTarefa
            icone="share"
            titulo="Convidar famílias pelo WhatsApp"
            texto="A cidade cresce com quem já mora nela."
            onClick={() => void convidar()}
          />
        </Lista>
        {copiar === "copiado" && (
          <p role="status" className="px-4 pt-2 text-corpo-p text-muted-foreground">
            Convite copiado. Cole na conversa do WhatsApp.
          </p>
        )}
        {copiar === "manual" && (
          <Campo id="convite-cidade" rotulo="Copie o convite e cole no WhatsApp" className="px-4">
            <AreaDeTexto id="convite-cidade" readOnly value={convite} />
          </Campo>
        )}
      </section>
    </div>
  )
}
