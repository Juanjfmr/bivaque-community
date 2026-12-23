import { useQueryClient } from "@tanstack/react-query"
import { type AtendimentoDoNegocio, salvarAtendimento } from "@/lib/dados/prestador"
import { Botao, ErroDoCampo, Interruptor } from "@/src/ds"
import { guardarAtendimentoNoCache } from "@/src/meu-negocio/consulta"
import {
  apagarRascunhoSeAindaFor,
  lerRascunhos,
  type RascunhoDeAlcance,
  rascunhoDaParte,
} from "@/src/meu-negocio/rascunho"
import { chaveDaParte, useEnvio } from "./useEnvio"

/** Alcance da conta de prestador: liga e desliga a presença da página na busca. */
export function EditorDeAlcance({
  escopo,
  atendimento,
  rascunho,
  aoMudar,
  aoConcluir,
}: {
  escopo: string
  atendimento: AtendimentoDoNegocio
  rascunho: RascunhoDeAlcance | undefined
  aoMudar: (rascunho: RascunhoDeAlcance | null) => void
  aoConcluir: (aviso: string) => void
}) {
  const cliente = useQueryClient()
  const envio = useEnvio(chaveDaParte(escopo, "alcance"))
  const ativo = rascunho?.ativo ?? atendimento.alcanceAtivo
  const onde = atendimento.comunidade ?? atendimento.cidade ?? null

  const mudarAtivo = (proximo: boolean) => {
    envio.setErro("")
    aoMudar(proximo === atendimento.alcanceAtivo ? null : { tipo: "alcance", ativo: proximo })
  }

  const enviar = async () => {
    const enviado = rascunhoDaParte(lerRascunhos(escopo), "alcance")
    const resultado = await envio.executar("alcance", () => salvarAtendimento(ativo))
    if (resultado.tipo !== "enviado") return
    guardarAtendimentoNoCache(cliente, escopo, resultado.valor)
    if (apagarRascunhoSeAindaFor(escopo, "alcance", enviado)) aoConcluir("Alcance atualizado.")
  }

  return (
    <div className="grid gap-4">
      <div className="flex min-h-14 items-center gap-3 rounded-folha bg-card p-4 shadow-[inset_0_0_0_1px_var(--bv-linha)]">
        <div className="min-w-0 flex-1">
          <b className="block text-corpo font-semibold">Aparecer na busca</b>
          <span className="block text-corpo-p text-muted-foreground">
            {ativo
              ? "Sua página aparece na busca e na lista de negócios."
              : "Sua página sai da busca e da lista de negócios."}
            {onde === null ? "" : ` Vale para ${onde}.`}
          </span>
        </div>
        <Interruptor
          aria-label="Aparecer na busca"
          checked={ativo}
          onCheckedChange={(marcado) => mudarAtivo(marcado)}
        />
      </div>

      {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}

      <Botao
        type="button"
        cheio
        arredondado="bloco"
        carregando={envio.enviando}
        textoCarregando="Salvando"
        onClick={() => void enviar()}
      >
        Salvar alcance
      </Botao>
    </div>
  )
}
