import type { ReactNode } from "react"
import { Avatar, Botao, Campo, Entrada, Icon } from "@/src/ds"
import { MolduraDaEntrada } from "./MolduraDaEntrada"

function iniciaisDe(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0] ?? "")
    .join("")
    .toUpperCase()
}

/** Última tela: o cartão se preenche enquanto a pessoa escreve, como ela vai aparecer. */
export function PassoNome({
  nome,
  mudar,
  enviar,
  descricao,
  situacao,
  lugar,
  acao,
  ocupado,
  bloqueado,
  erro,
  voltar,
}: {
  nome: string
  mudar: (nome: string) => void
  enviar: () => void
  descricao: ReactNode
  /** o que já está confirmado; nada quando a confirmação ainda depende do envio */
  situacao?: string
  lugar?: string | null
  acao: string
  ocupado: boolean
  bloqueado: boolean
  erro: string
  voltar?: (() => void) | undefined
}) {
  const curto = nome.trim().length < 2
  return (
    <MolduraDaEntrada
      passo="nome"
      titulo="Boas-vindas ao Bivaque"
      descricao={descricao}
      voltar={ocupado ? undefined : voltar}
    >
      <div className="flex min-w-0 items-center gap-4 rounded-folha bg-noite p-4 text-noite-foreground">
        <Avatar iniciais={iniciaisDe(nome)} tamanho="g" />
        <span className="grid min-w-0 flex-1 gap-0.5 wrap-anywhere">
          <b
            className={curto ? "disp text-titulo-3 text-noite-foreground/60" : "disp text-titulo-3"}
          >
            {nome.trim() || "Seu nome"}
          </b>
          {lugar && <span className="text-corpo-p text-noite-foreground/75">{lugar}</span>}
          {situacao && <span className="text-corpo-p font-semibold text-ceu">{situacao}</span>}
        </span>
        {situacao && <Icon name="check_circle" fill className="text-display text-ceu" />}
      </div>
      <form
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          if (!curto) enviar()
        }}
      >
        <Campo
          id="entrada-nome"
          rotulo="Nome ou apelido"
          ajuda="É assim que as outras famílias veem você. Evite o nome completo."
          erro={erro}
        >
          <Entrada
            autoComplete="given-name"
            enterKeyHint="done"
            value={nome}
            maxLength={80}
            disabled={ocupado}
            onChange={(evento) => mudar(evento.target.value)}
          />
        </Campo>
        <Botao type="submit" cheio tamanho="g" carregando={ocupado} disabled={bloqueado || curto}>
          {acao}
        </Botao>
      </form>
    </MolduraDaEntrada>
  )
}
