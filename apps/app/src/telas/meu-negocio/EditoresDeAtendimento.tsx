import { useQueryClient } from "@tanstack/react-query"
import {
  type AtendimentoDaFicha,
  type MinhaFicha,
  type MudancaDeAtendimento,
  mudarAtendimento,
} from "@/lib/dados/negocios"
import { Botao, Campo, Chip, Entrada, ErroDoCampo, Icon, Interruptor } from "@/src/ds"
import type { AcaoDoNegocio } from "@/src/meu-negocio/acoes"
import { atualizarFichaNoCache } from "@/src/meu-negocio/consulta"
import {
  apagarRascunhoSeAindaFor,
  lerRascunhos,
  type RascunhoDeAtendimento,
  type RascunhoDeFerias,
  type RascunhoDePagamento,
  type RascunhoDeParte,
  rascunhoDaParte,
} from "@/src/meu-negocio/rascunho"
import {
  DIAS_DE_FERIAS_MAX,
  diaISO,
  diaPorExtenso,
  erroDaVolta,
  FORMAS,
  MODOS,
} from "@/src/negocios/atendimento"
import { chaveDaParte, useEnvio } from "./useEnvio"

/**
 * Como atende, pagamento e pausa viajam na mesma rota, uma informação por envio. Cada
 * resposta entra no cache só no campo que mudou. "Hoje não atendo" e férias dividem a
 * trava, porque o servidor devolve as duas juntas.
 */
function useMudanca(escopo: string, trava: string) {
  const cliente = useQueryClient()
  const envio = useEnvio(chaveDaParte(escopo, trava))
  const salvar = async (
    acao: AcaoDoNegocio,
    mudanca: MudancaDeAtendimento,
    campo: keyof AtendimentoDaFicha,
  ): Promise<boolean> => {
    const resultado = await envio.executar(acao, () => mudarAtendimento(mudanca))
    if (resultado.tipo !== "enviado") return false
    const { valor } = resultado
    atualizarFichaNoCache(cliente, escopo, (atual) => ({ ...atual, [campo]: valor[campo] }))
    return true
  }
  return { envio, salvar }
}

type PropsDoEditor<T extends RascunhoDeParte> = {
  escopo: string
  ficha: MinhaFicha
  rascunho: T | undefined
  aoMudar: (rascunho: T | null) => void
  aoConcluir: (aviso: string) => void
}

function Marcas({
  rotulo,
  opcoes,
  marcadas,
  trocar,
}: {
  rotulo: string
  opcoes: readonly Readonly<{ id: string; rotulo: string }>[]
  marcadas: readonly string[]
  trocar: (marcadas: readonly string[]) => void
}) {
  return (
    <fieldset className="flex min-w-0 flex-wrap gap-2">
      <legend className="sr-only">{rotulo}</legend>
      {opcoes.map((opcao) => (
        <Chip
          key={opcao.id}
          on={marcadas.includes(opcao.id)}
          onClick={() =>
            trocar(
              opcoes
                .map((outra) => outra.id)
                .filter((id) => marcadas.includes(id) !== (id === opcao.id)),
            )
          }
        >
          {opcao.rotulo}
        </Chip>
      ))}
    </fieldset>
  )
}

const iguais = (a: readonly string[], b: readonly string[]) => a.join() === b.join()

export function EditorDeAtendimento({
  escopo,
  ficha,
  rascunho,
  aoMudar,
  aoConcluir,
}: PropsDoEditor<RascunhoDeAtendimento>) {
  const { envio, salvar } = useMudanca(escopo, "atendimento")
  const modos = rascunho?.modos ?? ficha.modos
  const enviar = async () => {
    const enviado = rascunhoDaParte(lerRascunhos(escopo), "atendimento")
    if (!(await salvar("atendimento", { modos }, "modos"))) return
    if (apagarRascunhoSeAindaFor(escopo, "atendimento", enviado)) aoConcluir("Página atualizada.")
  }
  return (
    <div className="grid gap-4">
      <Marcas
        rotulo="Como atende"
        opcoes={MODOS}
        marcadas={modos}
        trocar={(novos) => {
          envio.setErro("")
          aoMudar(iguais(novos, ficha.modos) ? null : { tipo: "atendimento", modos: novos })
        }}
      />
      {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}
      <Botao
        cheio
        arredondado="bloco"
        carregando={envio.enviando}
        textoCarregando="Salvando"
        onClick={() => void enviar()}
      >
        Salvar
      </Botao>
    </div>
  )
}

export function EditorDePagamento({
  escopo,
  ficha,
  rascunho,
  aoMudar,
  aoConcluir,
}: PropsDoEditor<RascunhoDePagamento>) {
  const { envio, salvar } = useMudanca(escopo, "pagamento")
  const formas = rascunho?.formas ?? ficha.pagamentos
  const enviar = async () => {
    const enviado = rascunhoDaParte(lerRascunhos(escopo), "pagamento")
    if (!(await salvar("pagamento", { pagamentos: formas }, "pagamentos"))) return
    if (apagarRascunhoSeAindaFor(escopo, "pagamento", enviado)) aoConcluir("Página atualizada.")
  }
  return (
    <div className="grid gap-4">
      <Marcas
        rotulo="Formas de pagamento"
        opcoes={FORMAS}
        marcadas={formas}
        trocar={(novas) => {
          envio.setErro("")
          aoMudar(iguais(novas, ficha.pagamentos) ? null : { tipo: "pagamento", formas: novas })
        }}
      />
      {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}
      <Botao
        cheio
        arredondado="bloco"
        carregando={envio.enviando}
        textoCarregando="Salvando"
        onClick={() => void enviar()}
      >
        Salvar
      </Botao>
    </div>
  )
}

export function EditorDeFerias({
  escopo,
  ficha,
  rascunho,
  aoMudar,
  aoConcluir,
}: PropsDoEditor<RascunhoDeFerias>) {
  const { envio, salvar } = useMudanca(escopo, "pausa")
  const salva = ficha.pausa?.voltaEm ?? null
  const volta = rascunho?.volta ?? salva ?? ""
  const problema = erroDaVolta(volta)

  const enviar = async (voltaEm: string | null, aviso: string) => {
    const enviado = rascunhoDaParte(lerRascunhos(escopo), "ferias")
    if (!(await salvar("ferias", { voltaEm }, "pausa"))) return
    if (apagarRascunhoSeAindaFor(escopo, "ferias", enviado)) aoConcluir(aviso)
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault()
        envio.setTentou(true)
        if (problema !== null) return
        void enviar(volta, `Aviso no ar: você volta em ${diaPorExtenso(volta)}.`)
      }}
    >
      <Campo
        id="negocio-volta"
        rotulo="Volto a atender em"
        ajuda={
          problema === null
            ? `As famílias veem “De férias, volta em ${diaPorExtenso(volta)}”. No dia, o aviso sai sozinho.`
            : "Escolha o dia em que você volta. O aviso sai sozinho nesse dia."
        }
        erro={envio.tentou && problema !== null ? problema : undefined}
      >
        <Entrada
          id="negocio-volta"
          type="date"
          min={diaISO(1)}
          max={diaISO(DIAS_DE_FERIAS_MAX)}
          value={volta}
          onChange={(evento) => {
            envio.setErro("")
            const novo = evento.target.value
            aoMudar(novo === (salva ?? "") ? null : { tipo: "ferias", volta: novo })
          }}
        />
      </Campo>
      {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}
      <Botao
        type="submit"
        cheio
        arredondado="bloco"
        carregando={envio.enviando}
        textoCarregando="Salvando"
      >
        Avisar as famílias
      </Botao>
      {salva !== null && (
        <Botao
          variante="tonal"
          cheio
          arredondado="bloco"
          disabled={envio.enviando}
          onClick={() => void enviar(null, "Aviso de férias retirado.")}
        >
          Já voltei
        </Botao>
      )}
    </form>
  )
}

/** Vale só para o dia de hoje na cidade do negócio; o servidor desliga sozinho. */
export function HojeNaoAtendo({
  escopo,
  ficha,
  avisar,
}: {
  escopo: string
  ficha: MinhaFicha
  avisar: (texto: string) => void
}) {
  const { envio, salvar } = useMudanca(escopo, "pausa")
  const ligado = ficha.pausa?.hoje === true
  const mudar = async (hojeNaoAtendo: boolean) => {
    if (!(await salvar("hoje", { hojeNaoAtendo }, "pausa"))) return
    avisar(hojeNaoAtendo ? "Aviso no ar até o fim do dia." : "Aviso retirado.")
  }
  return (
    <div className="px-4 py-2">
      <div className="flex min-h-14 items-center gap-3">
        <Icon name="storefront" className="flex-none text-primary" />
        <span className="min-w-0 flex-1">
          <b className="block text-corpo font-semibold">Hoje não atendo</b>
          <span className="block text-corpo-p text-muted-foreground">
            {ligado
              ? "As famílias já veem. Amanhã volta sozinho"
              : "Vale só hoje e desliga sozinho"}
          </span>
        </span>
        <Interruptor
          aria-label="Hoje não atendo"
          checked={ligado}
          disabled={envio.enviando}
          onCheckedChange={(marcado) => void mudar(marcado)}
        />
      </div>
      {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}
    </div>
  )
}
