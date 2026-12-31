import { z } from "zod"

/** Formato do mês previsto da chegada (o mesmo de `listings.moving_month`). */
export const MES_DA_MUDANCA = /^(0[1-9]|1[0-2])\/[0-9]{4}$/

/** Identificador estável de um passo da Minha Mudança. */
export const PASSO_DA_MUDANCA = /^[a-z0-9-]{1,40}$/

export const ESTADOS_DO_PASSO = ["feito", "a-fazer", "dispensado"] as const
export type EstadoDoPasso = (typeof ESTADOS_DO_PASSO)[number]

/**
 * Corpo estrito do PATCH /api/app/mudanca: ou o mês (`null` tira a data), ou um
 * passo com o seu estado. Trocar o mês e mudar um passo são operações
 * diferentes e nunca vão juntas no mesmo corpo.
 */
export const MudancaMesSchema = z
  .strictObject({
    mes: z.string().regex(MES_DA_MUDANCA).nullable(),
  })
  .readonly()

export const MudancaPassoSchema = z
  .strictObject({
    passo: z.string().regex(PASSO_DA_MUDANCA),
    estado: z.enum(ESTADOS_DO_PASSO),
  })
  .readonly()

export const MudancaPatchSchema = z.union([MudancaMesSchema, MudancaPassoSchema]).readonly()

export type MudancaPatch = z.infer<typeof MudancaPatchSchema>

/**
 * Os passos da Minha Mudança: o app mostra a lista e o servidor lembra o da semana.
 * `dias` conta a partir do primeiro dia do mês previsto (negativo é antes). O banco tem os mesmos
 * ids e dias em `private.moving_reminder_steps`; tests/scope confere.
 */
export const PASSOS_DA_MUDANCA = [
  { id: "g1a", titulo: "Fechar o frete e a descarga", dias: -30 },
  { id: "g2a", titulo: "Pedir o histórico escolar", dias: -20 },
  { id: "g1b", titulo: "Limpar o ar-condicionado", dias: -3 },
  { id: "g1c", titulo: "Fazer a faxina antes da descarga", dias: -2 },
  { id: "g3a", titulo: "Revisar a parte elétrica", dias: 2 },
  { id: "g1e", titulo: "Achar padaria, mercado e farmácia", dias: 3 },
  { id: "g2b", titulo: "Visitar as escolas", dias: 5 },
  { id: "g2c", titulo: "Combinar a condução escolar", dias: 10 },
  { id: "g1d", titulo: "Atualizar o documento do carro", dias: 15 },
] as const

export type IdDoPassoDaMudanca = (typeof PASSOS_DA_MUDANCA)[number]["id"]
