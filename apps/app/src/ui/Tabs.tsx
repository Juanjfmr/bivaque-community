import { Tabs as BaseTabs } from "@base-ui/react/tabs"
import type { ReactNode } from "react"

export type Aba = { valor: string; rotulo: string; painel: ReactNode }

export type TabsProps = {
  abas: Aba[]
  valor: string
  aoMudar: (valor: string) => void
  /** `segmented`: pílula deslizante sobre o poço; `underline`: trilha embaixo. */
  variante?: "segmented" | "underline"
  rotulo: string
}

export function Tabs({ abas, valor, aoMudar, variante = "segmented", rotulo }: TabsProps) {
  return (
    <BaseTabs.Root
      value={valor}
      onValueChange={(novo) => aoMudar(String(novo))}
      className="bv-tabs"
    >
      <BaseTabs.List className="bv-tabs__lista" data-variante={variante} aria-label={rotulo}>
        {abas.map((aba) => (
          <BaseTabs.Tab key={aba.valor} value={aba.valor} className="bv-tabs__aba bv-label">
            {aba.rotulo}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator className="bv-tabs__indicador" />
      </BaseTabs.List>
      {abas.map((aba) => (
        <BaseTabs.Panel key={aba.valor} value={aba.valor} className="bv-tabs__painel">
          {aba.painel}
        </BaseTabs.Panel>
      ))}
    </BaseTabs.Root>
  )
}
