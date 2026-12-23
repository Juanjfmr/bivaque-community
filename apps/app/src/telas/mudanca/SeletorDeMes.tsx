import { Botao, BotaoIcone } from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { NOMES_MES } from "@/src/mudanca/conteudo"

/**
 * Seletor de mês e ano (MM/AAAA) da Minha Mudança, só com peças do DS.
 * Meses fora da janela aceita pelo servidor ficam desabilitados.
 */
export function SeletorDeMes({
  ano,
  mes,
  onAno,
  onMes,
  minAno,
  maxAno,
  permitido,
}: {
  ano: number
  mes: number | null
  onAno: (ano: number) => void
  onMes: (indice: number) => void
  minAno: number
  maxAno: number
  permitido: (ano: number, mesIndice: number) => boolean
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between px-4">
        <BotaoIcone
          icone="chevron_left"
          rotulo="Ano anterior"
          variante="texto"
          onClick={() => onAno(ano - 1)}
          disabled={ano <= minAno}
        />
        <b className="disp num text-titulo-2 font-semibold" aria-live="polite">
          {ano}
        </b>
        <BotaoIcone
          icone="chevron_right"
          rotulo="Próximo ano"
          variante="texto"
          onClick={() => onAno(ano + 1)}
          disabled={ano >= maxAno}
        />
      </div>
      <div className="grid grid-cols-4 gap-2 px-4" role="radiogroup" aria-label="Mês">
        {NOMES_MES.map((nome, indice) => {
          const selecionado = mes === indice
          const habilitado = permitido(ano, indice)
          return (
            <Botao
              key={nome}
              role="radio"
              aria-checked={selecionado}
              aria-label={nome}
              variante={selecionado ? "principal" : "tonal"}
              tamanho="p"
              cheio
              disabled={!habilitado}
              onClick={() => onMes(indice)}
              className={cn("capitalize", !habilitado && "opacity-50")}
            >
              {nome.slice(0, 3)}
            </Botao>
          )
        })}
      </div>
    </div>
  )
}
