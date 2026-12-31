import { Botao, Entrada, Interruptor } from "@/src/ds"
import { DIAS_DA_SEMANA, type FaixaEmEdicao, type SemanaEmEdicao } from "@/src/meu-negocio/semana"

const PADRAO: FaixaEmEdicao = { abre: "08:00", fecha: "18:00" }

/** Liga o dia, diz a hora de abrir e fechar; um intervalo (almoço) vira a segunda faixa. */
export function DiasDaSemana({
  semana,
  aoMudar,
}: {
  semana: SemanaEmEdicao
  aoMudar: (semana: SemanaEmEdicao) => void
}) {
  const trocar = (dia: string, faixas: readonly FaixaEmEdicao[]) => {
    const { [dia]: _fora, ...resto } = semana
    aoMudar(faixas.length === 0 ? resto : { ...resto, [dia]: faixas })
  }

  return (
    <fieldset className="grid gap-3">
      <legend className="text-corpo-p font-semibold">Dias e horas</legend>
      <p className="text-corpo-p text-muted-foreground">
        Marque para aparecer no filtro "Aberto agora".
      </p>
      {DIAS_DA_SEMANA.map(([dia, nome]) => {
        const faixas = semana[dia] ?? []
        return (
          <div key={dia} className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-corpo">{nome}</span>
              <Interruptor
                aria-label={`Abre ${nome}`}
                checked={faixas.length > 0}
                onCheckedChange={(ligado) => trocar(dia, ligado ? [PADRAO] : [])}
              />
            </div>
            {faixas.map((faixa, indice) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: as faixas do dia não mudam de ordem
                key={indice}
                className="grid grid-cols-2 gap-3"
              >
                {(["abre", "fecha"] as const).map((campo) => (
                  <Entrada
                    key={campo}
                    type="time"
                    aria-label={`${nome}: ${campo}`}
                    value={faixa[campo]}
                    onChange={(evento) =>
                      trocar(
                        dia,
                        faixas.map((atual, i) =>
                          i === indice ? { ...atual, [campo]: evento.target.value } : atual,
                        ),
                      )
                    }
                  />
                ))}
              </div>
            ))}
            {faixas.length > 0 && (
              <Botao
                type="button"
                variante="texto"
                onClick={() =>
                  trocar(
                    dia,
                    faixas.length > 1
                      ? faixas.slice(0, 1)
                      : [
                          { abre: faixas[0]?.abre ?? PADRAO.abre, fecha: "12:00" },
                          { abre: "13:00", fecha: faixas[0]?.fecha ?? PADRAO.fecha },
                        ],
                  )
                }
              >
                {faixas.length > 1 ? "Tirar o intervalo" : "Adicionar intervalo"}
              </Botao>
            )}
          </div>
        )
      })}
    </fieldset>
  )
}
