/**
 * Ponto único dos blocos de Explorar e Busca cuja tela ainda não existe no
 * roteador: evento, grupo e verbete do guia. Enquanto false, o bloco não é
 * mostrado e a tela não pede que a pessoa toque nele. Para religar quando a
 * tela existir no roteador, troque false por true aqui e remova o nome da
 * lista de pendências do teste de destinos internos.
 */
export const BLOCOS_COM_TELA = {
  evento: false,
  grupo: false,
  guia: false,
} as const
