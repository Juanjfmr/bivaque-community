import { useState } from "react"
import type { Negocio } from "@/lib/dados/negocios"
import {
  AreaDeTexto,
  ArteNome,
  Botao,
  Campo,
  CartaoCompartilhar,
  Folha,
  FolhaCabecalho,
  useAvisos,
} from "@/src/ds"
import { formaDaCategoria, iconeDaCategoria } from "@/src/inicio/categorias"
import { segmento } from "@/src/negocios/busca"
import { textoParaCompartilhar } from "@/src/negocios/ficha"

/** O cartão do negócio antes de enviar. Só leva o que a página já mostra e nunca o telefone. */
export default function Compartilhar({
  aberta,
  onFechar,
  negocio,
}: {
  aberta: boolean
  onFechar: () => void
  negocio: Negocio
}) {
  const avisar = useAvisos()
  const [manual, setManual] = useState(false)
  const texto = textoParaCompartilhar(negocio)
  const foto = negocio.fotos[0]?.url
  const pelaConversa = typeof navigator.share === "function"

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      avisar({ texto: "Copiado. Cole na conversa." })
      onFechar()
    } catch {
      setManual(true)
    }
  }
  const compartilhar = async () => {
    try {
      await navigator.share({ title: negocio.nome, text: texto })
      onFechar()
    } catch (erro) {
      /* desistir no meio não é erro */
      if (!(erro instanceof DOMException && erro.name === "AbortError")) setManual(true)
    }
  }

  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho titulo="Compartilhar" descricao="Confira a prévia antes de enviar." />
        <div className="grid gap-3 px-6 pt-2">
          <CartaoCompartilhar
            nome={negocio.nome}
            detalhe={segmento(negocio)}
            assinatura={["Bivaque", negocio.cidade].filter(Boolean).join(" · ")}
            {...(foto === undefined ? {} : { foto })}
            semFoto={
              <ArteNome
                id={negocio.id}
                nome={negocio.nome}
                forma={formaDaCategoria(negocio.categoria)}
                icone={iconeDaCategoria(negocio.categoria)}
                className="absolute inset-0"
              />
            }
          />
          {manual && (
            <Campo id="compartilhar-texto" rotulo="Selecione o texto para copiar">
              <AreaDeTexto
                id="compartilhar-texto"
                readOnly
                value={texto}
                onFocus={(evento) => evento.target.select()}
              />
            </Campo>
          )}
          {pelaConversa && (
            <Botao cheio icone="share" onClick={() => void compartilhar()}>
              Compartilhar pelo aparelho
            </Botao>
          )}
          <Botao
            cheio
            variante={pelaConversa ? "tonal" : "principal"}
            icone="content_copy"
            onClick={() => void copiar()}
          >
            Copiar texto e link
          </Botao>
          <p className="text-center text-corpo-p text-muted-foreground">
            O texto vai pronto para colar na conversa.
          </p>
        </div>
      </div>
    </Folha>
  )
}
