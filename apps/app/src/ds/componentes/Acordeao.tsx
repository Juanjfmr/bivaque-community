import { Accordion } from "@base-ui/react/accordion"
import { type ReactNode, useState } from "react"
import { cn } from "../cn"
import { Icon } from "./Icon"

export type ItemDoAcordeao = Readonly<{ id: string; titulo: string; conteudo: ReactNode }>

/** Lista de perguntas que abre uma resposta por vez. Só a aparência, sem texto de tela. */
export function Acordeao({
  itens,
  className,
}: {
  itens: readonly ItemDoAcordeao[]
  className?: string
}) {
  const [abertos, setAbertos] = useState<string[]>([])
  return (
    <Accordion.Root
      value={abertos}
      onValueChange={(valor) => setAbertos(valor as string[])}
      className={cn("divide-y divide-linha rounded-folha bg-card px-4", className)}
    >
      {itens.map((item) => {
        const aberto = abertos.includes(item.id)
        return (
          <Accordion.Item key={item.id}>
            {/* biome-ignore lint/a11y/useHeadingContent: o gatilho do acordeão é o conteúdo do título */}
            <Accordion.Header render={<h2 />}>
              <Accordion.Trigger className="toque group flex min-h-14 w-full items-center justify-between gap-2 py-3 text-left font-semibold">
                <span className="min-w-0 wrap-break-word">{item.titulo}</span>
                <Icon
                  name="expand_more"
                  className={cn("motion-safe:transition-transform", aberto && "rotate-180")}
                />
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel className="pb-4 text-corpo text-muted-foreground motion-safe:transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0">
              {item.conteudo}
            </Accordion.Panel>
          </Accordion.Item>
        )
      })}
    </Accordion.Root>
  )
}
