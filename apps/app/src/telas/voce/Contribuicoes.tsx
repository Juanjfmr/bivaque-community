import { useLocation, useNavigate } from "@tanstack/react-router"
import { Abas, AbasConteudo, AbasGatilho, AbasLista, NumeroAnimado } from "@/src/ds"
import {
  ABAS_DAS_CONTRIBUICOES,
  type AbaDasContribuicoes,
  abaDasContribuicoes,
  caminhoDasContribuicoes,
} from "@/src/voce/abas-das-contribuicoes"
import {
  desapegosDosMeus,
  perguntasDasMinhas,
  useMeusDesapegos,
  useMinhasIndicacoes,
  useMinhasPerguntas,
} from "@/src/voce/consulta"
import { telaDaLeitura } from "@/src/voce/falha"
import { MeusDesapegos } from "./MeusDesapegos"
import { MinhasIndicacoes } from "./MinhasIndicacoes"
import { MinhasPerguntas } from "./MinhasPerguntas"
import { TituloDaOpcao } from "./TituloDaOpcao"

const ROTULOS: Readonly<Record<AbaDasContribuicoes, string>> = {
  indicacoes: "Indicações",
  perguntas: "Perguntas",
  desapegos: "Desapegos",
}

/** Quantas já carregaram; `mais` avisa que há outra página. Sem leitura, não há número. */
type Contagem = Readonly<{ total: number; mais: boolean }> | null

/** Minhas contribuições (`/voce?opcao=contribuicoes`): indicações, perguntas e desapegos. */
export function Contribuicoes() {
  const localizacao = useLocation()
  const navegar = useNavigate()
  const aba = abaDasContribuicoes(localizacao.searchStr)
  const indicacoes = useMinhasIndicacoes()
  const perguntas = useMinhasPerguntas()
  const desapegos = useMeusDesapegos()

  const contagens: Readonly<Record<AbaDasContribuicoes, Contagem>> = {
    indicacoes:
      telaDaLeitura(indicacoes) !== "dados" || indicacoes.data === undefined
        ? null
        : { total: indicacoes.data.length, mais: false },
    perguntas:
      telaDaLeitura(perguntas) !== "dados" || perguntas.data === undefined
        ? null
        : { total: perguntasDasMinhas(perguntas.data.pages).length, mais: perguntas.hasNextPage },
    desapegos:
      telaDaLeitura(desapegos) !== "dados" || desapegos.data === undefined
        ? null
        : { total: desapegosDosMeus(desapegos.data.pages).length, mais: desapegos.hasNextPage },
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-3 px-4 pt-2 pb-4">
      <TituloDaOpcao>Minhas contribuições</TituloDaOpcao>
      <Abas
        value={aba}
        onValueChange={(valor) => {
          const nova = ABAS_DAS_CONTRIBUICOES.find((item) => item === valor)
          if (nova !== undefined) {
            void navegar({ href: caminhoDasContribuicoes(nova), replace: true })
          }
        }}
      >
        <AbasLista aria-label="Contribuições">
          {ABAS_DAS_CONTRIBUICOES.map((item) => {
            const contagem = contagens[item]
            return (
              <AbasGatilho key={item} value={item} className="grid min-h-16 content-end">
                {contagem !== null && (
                  <span className="num text-subtitulo font-bold">
                    <NumeroAnimado valor={contagem.total} />
                    {contagem.mais && "+"}
                  </span>
                )}
                <span>{ROTULOS[item]}</span>
              </AbasGatilho>
            )
          })}
        </AbasLista>
        <AbasConteudo value={aba} className="grid gap-3">
          {aba === "indicacoes" && <MinhasIndicacoes consulta={indicacoes} />}
          {aba === "perguntas" && <MinhasPerguntas consulta={perguntas} />}
          {aba === "desapegos" && <MeusDesapegos consulta={desapegos} />}
        </AbasConteudo>
      </Abas>
    </div>
  )
}
