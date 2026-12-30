/**
 * A quantidade de negócios que o visitante vê antes da conta (F01 R10).
 *
 * Os pedidos são os atalhos do app, em lista fechada: texto livre viraria um jeito
 * de descobrir se um nome está cadastrado. A categoria de cada um mora na função
 * do banco (`private.count_city_businesses`).
 */
export const PEDIDOS_COM_CONTAGEM: readonly string[] = [
  "aparelho",
  "conserto",
  "faxina",
  "comida",
  "frete",
  "festa",
  "beleza",
]

/** Tetos por IP e do projeto todo. Acima deles a tela segue sem o número. */
export const LIMITE_DA_CONTAGEM = {
  ipMax: 30,
  ipJanelaSegundos: 600,
  globalMax: 2000,
  globalJanelaSegundos: 3600,
} as const

/** Chave fixa do teto global, hasheada na rota. */
export const CHAVE_GLOBAL_DA_CONTAGEM = "contagem-visitante"
