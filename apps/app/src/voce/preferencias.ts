import {
  type CanalDaPreferencia,
  type CanalDoAviso,
  comTipo,
  type PreferenciasDeAviso,
  type TipoDoAviso,
} from "@/lib/dados/avisos"

export type RotuloDoTipo = Readonly<{ tipo: TipoDoAviso; rotulo: string; ajuda: string }>
export type RotuloDoCanal = Readonly<{ canal: CanalDoAviso; rotulo: string }>

/** O que a tela mostra; "Encontros" segue no contrato do servidor e volta quando houver tela de eventos. */
export const TIPOS_DE_AVISO: readonly RotuloDoTipo[] = [
  {
    tipo: "comments",
    rotulo: "Comentários",
    ajuda: "Quando alguém comenta ou responde ao que você publicou.",
  },
  {
    tipo: "product_news",
    rotulo: "Novidades do Bivaque",
    ajuda: "Mudanças e novidades do aplicativo.",
  },
  {
    tipo: "indications",
    rotulo: "Perguntas e indicações",
    ajuda: "Respostas e indicações na comunidade.",
  },
  { tipo: "messages", rotulo: "Mensagens", ajuda: "Quando você recebe uma mensagem." },
] as const

export const CANAIS_DE_AVISO: readonly RotuloDoCanal[] = [
  { canal: "in_app", rotulo: "Aplicativo" },
  { canal: "email", rotulo: "E-mail" },
  { canal: "push", rotulo: "Celular" },
] as const

export type ResumoDaCidade = PreferenciasDeAviso["resumoCidade"]

export function ehResumoDaCidade(valor: string): valor is ResumoDaCidade {
  return valor === "off" || valor === "daily" || valor === "weekly"
}

/** As chaves do tipo no corpo são as do servidor; `comTipo` faz o mapeamento. */
export function comTipoDeAviso(
  preferencias: PreferenciasDeAviso,
  tipo: TipoDoAviso,
  ativo: boolean,
): PreferenciasDeAviso {
  return comTipo(preferencias, tipo, ativo)
}

export function comResumoDaCidade(
  preferencias: PreferenciasDeAviso,
  resumo: ResumoDaCidade,
): PreferenciasDeAviso {
  return { ...preferencias, resumoCidade: resumo }
}

export function canalLigado(
  preferencias: PreferenciasDeAviso,
  tipo: TipoDoAviso,
  canal: CanalDoAviso,
): boolean {
  return (
    preferencias.channels.find((item) => item.notificationType === tipo && item.channel === canal)
      ?.enabled === true
  )
}

export function comCanal(
  preferencias: PreferenciasDeAviso,
  tipo: TipoDoAviso,
  canal: CanalDoAviso,
  ativo: boolean,
): PreferenciasDeAviso {
  const existe = preferencias.channels.some(
    (item) => item.notificationType === tipo && item.channel === canal,
  )
  const canais: readonly CanalDaPreferencia[] = existe
    ? preferencias.channels.map((item) =>
        item.notificationType === tipo && item.channel === canal
          ? { ...item, enabled: ativo }
          : item,
      )
    : [...preferencias.channels, { notificationType: tipo, channel: canal, enabled: ativo }]
  return { ...preferencias, channels: canais }
}
