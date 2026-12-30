// Fora de rotas.ts: só a conferência usa, e lá pesaria na abertura do app.
import { type NomeDeRota, ROTAS } from "./rotas"

/** Os 33 nomes da seção 1 do inventário, sem as rotas internas do app. */
export const NOMES_DAS_33: readonly NomeDeRota[] = ROTAS.filter(
  (rota) =>
    rota.nome !== "grupo-administrar" &&
    rota.nome !== "mercado" &&
    rota.nome !== "indisponivel" &&
    rota.nome !== "avisos" &&
    rota.nome !== "termos-de-uso" &&
    rota.nome !== "verbete" &&
    rota.nome !== "lugares" &&
    rota.nome !== "lugar" &&
    rota.nome !== "perfil" &&
    rota.nome !== "cidade" &&
    rota.nome !== "alertas-de-imovel" &&
    rota.nome !== "pedido-novo" &&
    rota.nome !== "meu-negocio" &&
    rota.nome !== "sugerir-negocio" &&
    rota.nome !== "indicar" &&
    rota.nome !== "perguntar" &&
    rota.nome !== "anunciar" &&
    rota.nome !== "editar-anuncio" &&
    rota.nome !== "mudanca",
).map((rota) => rota.nome)
