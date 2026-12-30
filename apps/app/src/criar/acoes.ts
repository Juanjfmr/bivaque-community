import { type NomeDeRota, rotaPorNome } from "@/lib/navegacao/rotas"
import type { NomeIcone } from "@/src/ds"
import { useMinhaFicha } from "@/src/meu-negocio/consulta"
import { escopoDaConta } from "@/src/sessao/cache"
import { useVerificacaoDaConta } from "@/src/voce/consulta"

export type AcaoDeCriar = Readonly<{
  nome: Extract<NomeDeRota, "perguntar" | "indicar" | "anunciar" | "meu-negocio">
  rotulo: string
  icone: NomeIcone
  /** o texto de apoio, que só o celular mostra */
  texto: string
}>

/** O botão Criar: só o que já tem tela no app. Quem já cuida de um negócio vai direto a ele. */
export function acoesDeCriar(temNegocio: boolean): readonly AcaoDeCriar[] {
  return [
    {
      nome: "perguntar",
      rotulo: "Fazer uma pergunta",
      icone: "forum",
      texto: "As famílias da cidade respondem",
    },
    {
      nome: "indicar",
      rotulo: "Indicar um negócio",
      icone: "thumb_up",
      texto: "Alguém que você chamaria de novo",
    },
    {
      nome: "anunciar",
      rotulo: "Anunciar um desapego",
      icone: "sell",
      texto: "Venda ou doe o que não usa mais",
    },
    {
      nome: "meu-negocio",
      icone: "storefront",
      ...(temNegocio
        ? { rotulo: "Cuidar do meu negócio", texto: "Mude horário, fotos e descrição" }
        : { rotulo: "Divulgar meu negócio", texto: "Apareça quando alguém precisar" }),
    },
  ]
}

/** As ações para esta conta, já com o caminho. Sem resposta sobre a ficha, vale "Divulgar". */
export function useAcoesDeCriar() {
  const nivel = useVerificacaoDaConta().data?.nivel
  const ficha = useMinhaFicha(escopoDaConta(), nivel !== undefined)
  return {
    nivel,
    acoes: acoesDeCriar((ficha.data?.ficha ?? null) !== null).flatMap((acao) => {
      const rota = rotaPorNome(acao.nome)
      return rota === undefined ? [] : [{ ...acao, caminho: rota.caminho }]
    }),
  }
}
