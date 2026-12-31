import { useQueryClient } from "@tanstack/react-query"
import type { MinhaFicha } from "@/lib/dados/negocios"
import { salvarDetalhes } from "@/lib/dados/negocios"
import { AreaDeTexto, Botao, Campo, ErroDoCampo } from "@/src/ds"
import { atualizarFichaNoCache, lerFichaDoCache } from "@/src/meu-negocio/consulta"
import { erroDoHorario } from "@/src/meu-negocio/partes"
import {
  apagarRascunhoSeAindaFor,
  lerRascunhos,
  type RascunhoDeBairros,
  type RascunhoDeHorario,
  rascunhoDaParte,
} from "@/src/meu-negocio/rascunho"
import {
  erroDosTurnos,
  paraSemana,
  type Turno,
  textoDosTurnos,
  turnosDaSemana,
} from "@/src/meu-negocio/semana"
import { bairrosDoTexto, validarDetalhes } from "@/src/negocios/formulario"
import { DiasDaSemana } from "./DiasDaSemana"
import { chaveDaParte, useEnvio } from "./useEnvio"

/**
 * Horário e bairros viajam no mesmo PATCH: os dois editores dividem a mesma
 * trava (`detalhes`) e cada envio lê do cache o valor atual do outro campo.
 */

/**
 * Os dias e as horas, que valem em "Aberto agora" e "Atendem agora", e o texto que a página
 * mostra (até 240 caracteres). Texto vazio é escrito a partir dos dias marcados.
 */
export function EditorDeHorario({
  escopo,
  ficha,
  rascunho,
  aoMudar,
  aoConcluir,
}: {
  escopo: string
  ficha: MinhaFicha
  rascunho: RascunhoDeHorario | undefined
  aoMudar: (rascunho: RascunhoDeHorario | null) => void
  aoConcluir: (aviso: string) => void
}) {
  const cliente = useQueryClient()
  const envio = useEnvio(chaveDaParte(escopo, "detalhes"))
  const horarioSalvo = ficha.horario ?? ""
  const turnosSalvos = turnosDaSemana(ficha.semana ?? null, horarioSalvo !== "")
  const turnos = rascunho?.turnos ?? turnosSalvos
  /* o texto que o app escreveu não volta como se fosse do dono: muda junto com os dias */
  const salvo = horarioSalvo === textoDosTurnos(turnosSalvos) ? "" : horarioSalvo
  const texto = rascunho?.texto ?? salvo
  const problema = erroDoHorario(texto)

  const guardar = (valor: string, dias: readonly Turno[]) => {
    envio.setErro("")
    const igual = valor === salvo && JSON.stringify(dias) === JSON.stringify(turnosSalvos)
    aoMudar(igual ? null : { tipo: "horario", texto: valor, turnos: dias })
  }

  const enviar = async () => {
    const recusa = problema ?? erroDosTurnos(turnos)
    if (recusa !== null) {
      envio.setErro(recusa)
      return
    }
    const enviado = rascunhoDaParte(lerRascunhos(escopo), "horario")
    const bairrosAtuais = lerFichaDoCache(cliente, escopo)?.bairros ?? ficha.bairros
    const resultado = await envio.executar("horario", () =>
      salvarDetalhes({
        horario: texto.trim() === "" ? textoDosTurnos(turnos) : texto,
        bairros: bairrosAtuais,
        semana: paraSemana(turnos),
      }),
    )
    if (resultado.tipo !== "enviado") return
    atualizarFichaNoCache(cliente, escopo, (atual) => ({
      ...atual,
      horario: resultado.valor.horario,
      semana: resultado.valor.semana ?? null,
    }))
    if (apagarRascunhoSeAindaFor(escopo, "horario", enviado)) aoConcluir("Horário salvo.")
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault()
        void enviar()
      }}
    >
      <DiasDaSemana turnos={turnos} aoMudar={(novos) => guardar(texto, novos)} />

      <Campo
        id="negocio-horario"
        rotulo="Horário de atendimento"
        ajuda="Se preferir, escreva do seu jeito. Vazio, a página mostra os dias e as horas acima."
        erro={problema ?? undefined}
        contador={`${texto.length}/240`}
      >
        <AreaDeTexto
          id="negocio-horario"
          className="min-h-20"
          value={texto}
          maxLength={240}
          placeholder={textoDosTurnos(turnos) || "Ex.: Só com hora marcada"}
          onChange={(evento) => guardar(evento.target.value, turnos)}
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
        Salvar horário
      </Botao>
    </form>
  )
}

/** Bairros atendidos: até 20 nomes, um por linha ou separados por vírgula. */
export function EditorDeBairros({
  escopo,
  ficha,
  rascunho,
  aoMudar,
  aoConcluir,
}: {
  escopo: string
  ficha: MinhaFicha
  rascunho: RascunhoDeBairros | undefined
  aoMudar: (rascunho: RascunhoDeBairros | null) => void
  aoConcluir: (aviso: string) => void
}) {
  const cliente = useQueryClient()
  const envio = useEnvio(chaveDaParte(escopo, "detalhes"))
  const salvo = ficha.bairros.join("\n")
  const texto = rascunho?.texto ?? salvo
  const problema = validarDetalhes("", texto)

  const mudar = (valor: string) => {
    envio.setErro("")
    aoMudar(
      JSON.stringify(bairrosDoTexto(valor)) === JSON.stringify(ficha.bairros)
        ? null
        : { tipo: "bairros", texto: valor },
    )
  }

  const enviar = async () => {
    if (problema !== null) {
      envio.setErro(problema)
      return
    }
    const enviado = rascunhoDaParte(lerRascunhos(escopo), "bairros")
    const horarioAtual = lerFichaDoCache(cliente, escopo)?.horario ?? ficha.horario ?? ""
    const bairros = bairrosDoTexto(texto)
    const resultado = await envio.executar("bairros", () =>
      salvarDetalhes({ horario: horarioAtual, bairros }),
    )
    if (resultado.tipo !== "enviado") return
    atualizarFichaNoCache(cliente, escopo, (atual) => ({
      ...atual,
      bairros: resultado.valor.bairros,
    }))
    if (apagarRascunhoSeAindaFor(escopo, "bairros", enviado)) aoConcluir("Bairros salvos.")
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault()
        void enviar()
      }}
    >
      <Campo
        id="negocio-bairros"
        rotulo="Bairros atendidos"
        ajuda="Até 20 bairros, separados por linha ou vírgula."
        erro={problema ?? undefined}
        contador={`${bairrosDoTexto(texto).length} de 20`}
      >
        <AreaDeTexto
          id="negocio-bairros"
          className="min-h-32"
          value={texto}
          placeholder={"Um bairro por linha\nEx.: Centro\nFlores"}
          onChange={(evento) => mudar(evento.target.value)}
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
        Salvar bairros
      </Botao>
    </form>
  )
}
