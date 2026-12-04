import { type FormEvent, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { Campo } from "@/components/bivaque/campos"
import { Secao } from "@/components/bivaque/secao"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  CATEGORIAS_DO_RELATO,
  type CategoriaDoRelato,
  EXPLICACAO_DO_RELATO_MAX,
  enviarRelato,
} from "@/lib/dados/negocios"

/**
 * Relato privado sobre um negócio (V1-005), na ficha.
 *
 * Não exige conversa nem pedido anterior: quem mora na cidade pode relatar conduta, assédio,
 * segurança ou cobrança. O relato é privado: o responsável pelo negócio não vê quem relatou e a
 * pessoa só vê o próprio relato. A tela não promete mais do que o sistema garante: depois de
 * enviar, diz só que a equipe vai analisar — nada de prazo, de "negócio retirado do ar" ou de
 * quantas pessoas relataram.
 *
 * Quem tem uma conta da mesma família que já relatou este negócio recebe um aviso de que já há
 * relato em análise, sem dizer de quem. A ficha do próprio negócio não mostra este bloco.
 */
export function RelatarNegocio({ negocioId }: { readonly negocioId: string }) {
  const [aberto, setAberto] = useState(false)
  const [categoria, setCategoria] = useState<CategoriaDoRelato | "">("")
  const [explicacao, setExplicacao] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [enviado, setEnviado] = useState(false)

  function abrir() {
    setAberto(true)
    setEnviado(false)
    setErro(null)
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (ocupado) return
    if (categoria === "") {
      setErro("Escolha o assunto do relato.")
      return
    }
    if (explicacao.trim().length > EXPLICACAO_DO_RELATO_MAX) {
      setErro(`A explicação passa de ${EXPLICACAO_DO_RELATO_MAX} caracteres.`)
      return
    }
    setOcupado(true)
    setErro(null)
    try {
      await enviarRelato(negocioId, { categoria, explicacao })
      setEnviado(true)
      setAberto(false)
      setCategoria("")
      setExplicacao("")
    } catch (falha: unknown) {
      setErro(
        falha instanceof FalhaDaApi && falha.mensagem !== null
          ? falha.mensagem
          : "Não foi possível enviar o relato agora. Seu texto continua aqui — tente de novo.",
      )
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Secao titulo="Algo errado com este negócio?" className="max-w-2xl">
      <div data-bloco="relato" className="grid gap-3">
        <p className="text-sm text-(--on-surface-variant)">
          Você pode relatar o que viu, mesmo sem ter conversado ou pedido nada. O relato é privado:
          o responsável não vê quem enviou.
        </p>
        {enviado ? (
          <p role="status" data-estado="relato-enviado" className="text-sm text-(--primary)">
            Relato enviado. A equipe do Bivaque vai analisar.
          </p>
        ) : null}
        {aberto ? (
          <form
            data-formulario="relato"
            className="grid gap-3"
            aria-busy={ocupado}
            noValidate
            onSubmit={(evento) => void enviar(evento)}
          >
            <fieldset className="grid gap-1">
              <legend className="text-sm font-medium">Sobre o quê?</legend>
              {CATEGORIAS_DO_RELATO.map((item) => (
                <label key={item.valor} className="flex min-h-11 items-start gap-3 py-1">
                  <input
                    type="radio"
                    name="categoria-do-relato"
                    value={item.valor}
                    checked={categoria === item.valor}
                    onChange={() => setCategoria(item.valor)}
                    className="mt-1"
                  />
                  <span className="grid">
                    <span>{item.rotulo}</span>
                    <small className="text-[13px] text-(--on-surface-variant)">{item.ajuda}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <Campo
              id="relato-explicacao"
              rotulo="O que aconteceu (opcional)"
              area
              valor={explicacao}
              aoMudar={setExplicacao}
              nota={`${explicacao.length}/${EXPLICACAO_DO_RELATO_MAX} caracteres. Não inclua CPF, telefone nem endereço.`}
            />
            {erro === null ? null : (
              <p role="alert" data-estado="erro-do-relato" className="text-sm text-(--destructive)">
                {erro}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Botao
                type="button"
                tom="texto"
                disabled={ocupado}
                onClick={() => {
                  setAberto(false)
                  setErro(null)
                }}
              >
                Cancelar
              </Botao>
              <Botao type="submit" tom="contornado" icone="flag" disabled={ocupado}>
                {ocupado ? "Enviando…" : "Enviar relato"}
              </Botao>
            </div>
          </form>
        ) : (
          <div className="flex justify-start">
            <Botao tom="contornado" icone="flag" data-acao="relatar-negocio" onClick={abrir}>
              Relatar um problema
            </Botao>
          </div>
        )}
      </div>
    </Secao>
  )
}
