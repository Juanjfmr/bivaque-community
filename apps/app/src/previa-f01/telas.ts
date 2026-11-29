import type { ComponentType } from "react"
import { Cidade, Conta, Grupos, Vinculo } from "@/src/entrada/etapas-enxutas"
import type { PropsDaEtapa } from "./etapas-conta"
import type { IdDaEtapa } from "./fluxo"

/**
 * O mapa etapa → tela da entrada enxuta. Compartilhado pela prévia de design e
 * pela tela de produção; só a fonte de dados muda. `inicio` resolve o fim em
 * cada caminho (prévia ou app), por isso não entra aqui.
 */
export const TELAS_DA_ENTRADA: Record<Exclude<IdDaEtapa, "inicio">, ComponentType<PropsDaEtapa>> = {
  conta: Conta,
  vinculo: Vinculo,
  cidade: Cidade,
  grupos: Grupos,
}
