import { useState } from "react"
import { CLASSE_ITEM_MENU, MenuCaixa, MenuGatilho, MenuItem, MenuRaiz } from "../_primitivos/menu"
import { cn } from "../cn"
import { FolhaCabecalho } from "../padroes/Folha"
import { AreaDeTexto } from "./AreaDeTexto"
import { Botao } from "./Botao"
import { botaoIcone } from "./BotaoIcone"
import { Icon, type NomeIcone } from "./Icon"
import { Radio, RadioGrupo } from "./Radio"

export type ItemMenu = {
  icone: NomeIcone
  rotulo: string
  aoEscolher: () => void
  desativado?: boolean | undefined
}

/** Menu de três pontos. `avisado` marca que a pessoa já mandou um aviso sobre o item. */
export function Menu({
  itens,
  avisado,
  rotulo = "Mais opções",
}: {
  itens: ItemMenu[]
  avisado?: boolean
  rotulo?: string
}) {
  return (
    <MenuRaiz>
      <MenuGatilho
        aria-label={avisado ? `${rotulo}. Você enviou um aviso` : rotulo}
        className={botaoIcone()}
      >
        <Icon name="more_vert" />
        {avisado && (
          <span className="absolute right-1 bottom-1 grid size-4 place-items-center rounded-pilula bg-primary text-primary-foreground">
            <Icon name="done" className="text-legenda" />
          </span>
        )}
      </MenuGatilho>
      <MenuCaixa className="w-64">
        {itens.map((i) => (
          <MenuItem
            key={i.rotulo}
            disabled={i.desativado ?? false}
            onClick={i.aoEscolher}
            className={cn(CLASSE_ITEM_MENU)}
          >
            <Icon name={i.icone} />
            {i.rotulo}
          </MenuItem>
        ))}
      </MenuCaixa>
    </MenuRaiz>
  )
}

export const Acoes = Menu

/** Conteúdo da folha "o que está errado?": motivo obrigatório e nota opcional. */
export function FolhaRelatar({
  titulo,
  descricao,
  opcoes,
  aoEnviar,
  enviando,
  erro,
  limiteDaNota = 280,
}: {
  titulo: string
  descricao: string
  opcoes: string[]
  aoEnviar: (relato: { motivo: string; nota: string }) => void
  enviando?: boolean
  erro?: string | null | undefined
  limiteDaNota?: number
}) {
  const [motivo, selecionar] = useState("")
  const [nota, escrever] = useState("")
  return (
    <div className="min-h-0 overflow-y-auto pb-6">
      <FolhaCabecalho titulo={titulo} descricao={descricao} />
      <div className="px-6">
        <RadioGrupo
          aria-label="Motivo"
          value={motivo}
          onValueChange={(v) => selecionar(String(v))}
          className="divide-y divide-linha"
        >
          {opcoes.map((o) => (
            // biome-ignore lint/a11y/noLabelWithoutControl: o rádio está dentro do rótulo
            <label key={o} className="flex min-h-14 items-center wrap-break-word">
              <Radio value={o} className="-ml-3" />
              {o}
            </label>
          ))}
        </RadioGrupo>
        {/* biome-ignore lint/a11y/noLabelWithoutControl: o controle é a AreaDeTexto aninhada */}
        <label className="mt-3 block text-corpo-p font-semibold">
          Detalhes (opcional)
          <AreaDeTexto
            maxLength={limiteDaNota}
            value={nota}
            onChange={(ev) => escrever(ev.target.value)}
            placeholder="Evite dados pessoais."
            className="mt-2 min-h-24 p-3"
          />
        </label>
        {erro !== undefined && erro !== null && erro !== "" && (
          <p role="alert" className="mt-3 text-corpo-p text-fechado">
            {erro}
          </p>
        )}
        <Botao
          cheio
          arredondado="bloco"
          className="mt-4"
          disabled={!motivo}
          carregando={enviando}
          onClick={() => aoEnviar({ motivo, nota: nota.trim() })}
          icone="send"
        >
          {motivo ? "Enviar aviso" : "Escolha um motivo"}
        </Botao>
      </div>
    </div>
  )
}
