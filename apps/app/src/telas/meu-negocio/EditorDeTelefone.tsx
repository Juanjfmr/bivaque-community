import { useQueryClient } from "@tanstack/react-query"
import { formatarTelefone } from "@/lib/dados/negocios"
import { type ContaDoNegocio, salvarContaDoNegocio } from "@/lib/dados/prestador"
import { Botao, Campo, Entrada, ErroDoCampo, Interruptor, proximoCampo } from "@/src/ds"
import { guardarContaNoCache } from "@/src/meu-negocio/consulta"
import { erroDoTelefone } from "@/src/meu-negocio/partes"
import {
  apagarRascunhoSeAindaFor,
  lerRascunhos,
  type RascunhoDeTelefone,
  rascunhoDaParte,
} from "@/src/meu-negocio/rascunho"
import { chaveDaParte, useEnvio } from "./useEnvio"

/** O texto inicial do campo: o E.164 que o servidor devolve, como a pessoa lê. */
export function telefoneDoCampo(conta: ContaDoNegocio): string {
  return formatarTelefone(conta.telefone) ?? conta.telefone ?? ""
}

export type EnviadoDoTelefone = Readonly<{ valor: string; publico: boolean }>

/**
 * Telefone e se ele é público. A gravação segue exatamente a rota de conta do
 * prestador (`PATCH /api/app/prestador/conta`): sem código simulado. O número
 * digitado mora só no estado da tela (`valor`), nunca no rascunho.
 */
export function EditorDeTelefone({
  escopo,
  conta,
  valor,
  publico,
  aoMudarFone,
  aoMudarRascunho,
  aoConcluir,
}: {
  escopo: string
  conta: ContaDoNegocio
  valor: string
  publico: boolean
  aoMudarFone: (valor: string) => void
  aoMudarRascunho: (rascunho: RascunhoDeTelefone | null) => void
  aoConcluir: (aviso: string, enviado: EnviadoDoTelefone) => void
}) {
  const cliente = useQueryClient()
  const envio = useEnvio(chaveDaParte(escopo, "telefone"))
  const atualPublico = publico
  const problema = erroDoTelefone(valor)

  const mudarFone = (texto: string) => {
    envio.setErro("")
    aoMudarFone(texto)
  }

  const mudarPublico = (proximo: boolean) => {
    envio.setErro("")
    aoMudarRascunho(
      proximo === conta.telefonePublico ? null : { tipo: "telefone", publico: proximo },
    )
  }

  const enviar = async () => {
    if (problema !== null) {
      envio.setErro(problema)
      return
    }
    const digitado = valor.trim()
    const publicoEnviado = atualPublico
    const enviado = rascunhoDaParte(lerRascunhos(escopo), "telefone")
    const resultado = await envio.executar("telefone", () =>
      salvarContaDoNegocio({
        telefone: digitado === "" ? null : digitado,
        telefonePublico: publicoEnviado,
      }),
    )
    if (resultado.tipo !== "enviado") return
    guardarContaNoCache(cliente, escopo, resultado.valor)
    const limpou = apagarRascunhoSeAindaFor(escopo, "telefone", enviado)
    if (limpou) aoConcluir("Telefone salvo.", { valor: digitado, publico: publicoEnviado })
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault()
        void enviar()
      }}
      onKeyDown={proximoCampo}
    >
      <Campo
        id="negocio-telefone"
        rotulo="Telefone de contato"
        ajuda="Com DDD, como (92) 98888-7777. Deixe em branco para tirar o telefone."
        erro={problema ?? undefined}
      >
        <Entrada
          id="negocio-telefone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={valor}
          maxLength={40}
          placeholder="(92) 98888-7777"
          onChange={(evento) => mudarFone(evento.target.value)}
        />
      </Campo>

      <div className="flex min-h-14 items-center gap-3 rounded-folha bg-card p-4 shadow-[inset_0_0_0_1px_var(--bv-linha)]">
        <div className="min-w-0 flex-1">
          <b className="block text-corpo font-semibold">Mostrar o telefone na página</b>
          <span
            id="negocio-telefone-publico-ajuda"
            className="block text-corpo-p text-muted-foreground"
          >
            {atualPublico
              ? "Público: aparece na página para quem tem conta no Bivaque e abre o seu negócio. Visitante sem conta não vê o telefone."
              : "Privado: só você vê o telefone. As famílias não conseguem chamar por ele."}
          </span>
        </div>
        <Interruptor
          aria-label="Mostrar o telefone na página"
          aria-describedby="negocio-telefone-publico-ajuda"
          checked={atualPublico}
          onCheckedChange={(marcado) => mudarPublico(marcado)}
        />
      </div>

      {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}

      <Botao
        type="submit"
        cheio
        arredondado="bloco"
        carregando={envio.enviando}
        textoCarregando="Salvando"
      >
        Salvar telefone
      </Botao>
    </form>
  )
}
