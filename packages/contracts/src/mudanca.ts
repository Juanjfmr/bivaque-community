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
