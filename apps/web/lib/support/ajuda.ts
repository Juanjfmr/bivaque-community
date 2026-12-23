/**
 * Constantes da Ajuda no app.
 *
 * O limitador do chamado sem conta roda no banco (`public.support_guest_attempt`)
 * com os tetos abaixo; a chave é sempre HMAC-SHA256 do IP confiável, do contato
 * normalizado ou da chave fixa do teto global, nunca o valor em claro.
 */
export const LIMITE_DE_AJUDA = {
  ipMax: 10,
  contatoMax: 5,
  janelaSegundos: 600,
  globalMax: 200,
  globalJanelaSegundos: 3600,
} as const

/** Chave fixa do teto global por hora, hasheada na rota como os demais escopos. */
export const CHAVE_DO_LIMITE_GLOBAL = "ajuda-visitante"

/** Tamanho da página de "Meus chamados" no GET /api/app/ajuda. */
export const TAMANHO_PAGINA_AJUDA = 20
