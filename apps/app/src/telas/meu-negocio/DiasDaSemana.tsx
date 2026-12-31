import { Botao, BotaoIcone, Campo, Chip, ErroDoCampo, Selecao } from "@/src/ds"
import { cn } from "@/src/ds/cn"
import {
  alternarDiaInteiro,
  alternarPausa,
  DIAS_DA_SEMANA,
  diasLivres,
  ehDiaInteiro,
  erroDoTurno,
  type FaixaEmEdicao,
  maisUmTurno,
  marcarDia,
  TURNOS_MAX,
  type Turno,
} from "@/src/meu-negocio/semana"

const MEIAS_HORAS = Array.from({ length: 49 }, (_, indice) => indice * 30)
const hora = (minutos: number) =>
  `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`

function EscolhaDeHora({
  id,
  rotulo,
  valor,
  opcoes,
  aoMudar,
}: {
  id: string
  rotulo: string
  valor: number
  opcoes: readonly number[]
  aoMudar: (minutos: number) => void
}) {
  /* hora quebrada, gravada antes por outro caminho, continua na lista */
  const todas = opcoes.includes(valor) ? opcoes : [...opcoes, valor].sort((a, b) => a - b)
  return (
    <Campo id={id} rotulo={rotulo}>
      <Selecao
        id={id}
        value={String(valor)}
        onChange={(evento) => aoMudar(Number(evento.target.value))}
      >
        {todas.map((minutos) => (
          <option key={minutos} value={minutos}>
            {hora(minutos)}
          </option>
        ))}
      </Selecao>
    </Campo>
  )
}

/** Grupos de dias com o mesmo horário, com ou sem pausa. Um dia só fica em um grupo. */
export function DiasDaSemana({
  turnos,
  aoMudar,
}: {
  turnos: readonly Turno[]
  aoMudar: (turnos: readonly Turno[]) => void
}) {
  const trocar = (qual: number, turno: Turno) =>
    aoMudar(turnos.map((atual, indice) => (indice === qual ? turno : atual)))

  return (
    <div className="grid min-w-0 gap-6">
      {turnos.map((turno, qual) => {
        const inteiro = ehDiaInteiro(turno)
        const nome = turnos.length > 1 ? `Horário ${qual + 1}` : "Dias"
        const erro = turno.dias.length === 0 ? null : erroDoTurno(turno)
        const mudarFaixa = (indice: number, faixa: FaixaEmEdicao) =>
          trocar(qual, {
            ...turno,
            faixas: turno.faixas.map((atual, i) => (i === indice ? faixa : atual)),
          })
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: os grupos não mudam de ordem
          <section key={qual} aria-label={nome} className="grid min-w-0 gap-3">
            <div className="flex min-h-12 items-center justify-between">
              <h2 className="text-corpo font-semibold">{nome}</h2>
              {turnos.length > 1 && (
                <BotaoIcone
                  icone="close"
                  rotulo={`Tirar o horário ${qual + 1}`}
                  onClick={() => aoMudar(turnos.filter((_, indice) => indice !== qual))}
                />
              )}
            </div>
            <div className="@container">
              <div className="grid grid-cols-4 gap-1.5 @min-[17rem]:grid-cols-7">
                {DIAS_DA_SEMANA.map(([dia, curto, inteiroNome]) => {
                  const ligado = turno.dias.includes(dia)
                  return (
                    <button
                      key={dia}
                      type="button"
                      aria-pressed={ligado}
                      aria-label={inteiroNome}
                      onClick={() => aoMudar(marcarDia(turnos, qual, dia))}
                      className={cn(
                        "toque min-h-12 min-w-0 rounded-medio text-rotulo font-semibold focus-visible:outline-3 focus-visible:outline-ring",
                        ligado
                          ? "bg-primary text-primary-foreground"
                          : "bg-card shadow-[inset_0_0_0_1px_var(--bv-linha)]",
                      )}
                    >
                      {curto}
                    </button>
                  )
                })}
              </div>
            </div>
            {!inteiro &&
              turno.faixas.map(([abre, fecha], indice) => {
                const comPausa = turno.faixas.length > 1
                const id = `horario-${qual}-${indice}`
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: as faixas do dia não mudam de ordem
                  <div key={indice} className="grid grid-cols-2 gap-3">
                    <EscolhaDeHora
                      id={`${id}-abre`}
                      rotulo={
                        comPausa ? (indice === 0 ? "Antes da pausa" : "Depois da pausa") : "Abre"
                      }
                      valor={abre}
                      opcoes={MEIAS_HORAS.slice(0, -1)}
                      aoMudar={(minutos) => mudarFaixa(indice, [minutos, fecha])}
                    />
                    <EscolhaDeHora
                      id={`${id}-fecha`}
                      rotulo={comPausa ? "Até" : "Fecha"}
                      valor={fecha}
                      opcoes={MEIAS_HORAS.slice(1)}
                      aoMudar={(minutos) => mudarFaixa(indice, [abre, minutos])}
                    />
                    {fecha < abre && erro === null && (
                      <p className="col-span-2 text-corpo-p text-muted-foreground">
                        Fecha às {hora(fecha)} do dia seguinte.
                      </p>
                    )}
                  </div>
                )
              })}
            {erro !== null && <ErroDoCampo>{erro}</ErroDoCampo>}
            <div className="flex flex-wrap gap-2">
              <Chip on={inteiro} onClick={() => trocar(qual, alternarDiaInteiro(turno))}>
                24 horas
              </Chip>
              {!inteiro && (
                <Chip
                  on={turno.faixas.length > 1}
                  onClick={() => trocar(qual, alternarPausa(turno))}
                >
                  Fecho para o almoço
                </Chip>
              )}
            </div>
          </section>
        )
      })}
      {turnos.length < TURNOS_MAX &&
        diasLivres(turnos).length > 0 &&
        turnos.every((turno) => turno.dias.length > 0) && (
          <Botao
            type="button"
            variante="tonal"
            icone="add"
            onClick={() => aoMudar(maisUmTurno(turnos))}
          >
            Outro horário para os outros dias
          </Botao>
        )}
    </div>
  )
}
