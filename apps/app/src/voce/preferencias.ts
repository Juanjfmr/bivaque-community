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
    rotulo: "Respostas",
    ajuda: "Quando alguém responde ou comenta no que você publicou.",
  },
  {
    tipo: "indications",
    rotulo: "Perguntas que você pode responder",
    ajuda: "Quando alguém da sua cidade pergunta.",
  },
  { tipo: "messages", rotulo: "Mensagens", ajuda: "Quando você recebe uma mensagem." },
  {
    tipo: "product_news",
    rotulo: "Novidades do Bivaque",
    ajuda: "Mudanças e novidades do aplicativo.",
  },
] as const

/** Os avisos que o próprio Bivaque manda à pessoa: na central e, por escolha, no celular. */
export const AVISOS_DO_BIVAQUE = [
  {
    id: "procura",
    noCelular: "procuraNoCelular",
    rotulo: "O que você procura",
    ajuda: "Quando alguém anuncia algo que você pediu.",
  },
  {
    id: "lembretes",
    noCelular: "lembretesNoCelular",
    rotulo: "Lembretes",
    ajuda: "“Deu certo?”, “já vendeu?” e os passos da mudança.",
  },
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

/** O canal como um interruptor só: ligado se algum tipo mostrado na tela o usa. */
export function canalLigadoEmAlgum(
  preferencias: PreferenciasDeAviso,
  canal: CanalDoAviso,
): boolean {
  return (
    TIPOS_DE_AVISO.some((item) => canalLigado(preferencias, item.tipo, canal)) ||
    (canal === "push" && AVISOS_DO_BIVAQUE.some((item) => preferencias[item.noCelular]))
  )
}

/** Liga ou desliga o canal em todos os tipos da tela; os que ela não mostra ficam como estão. */
export function comCanalEmTodos(
  preferencias: PreferenciasDeAviso,
  canal: CanalDoAviso,
  ativo: boolean,
): PreferenciasDeAviso {
  return TIPOS_DE_AVISO.reduce(
    (atual, item) => comCanal(atual, item.tipo, canal, ativo),
    canal === "push"
      ? { ...preferencias, lembretesNoCelular: ativo, procuraNoCelular: ativo }
      : preferencias,
  )
}
