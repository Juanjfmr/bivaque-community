import type { ReactNode } from "react"
import { cn } from "../cn"
import { Botao } from "../componentes/Botao"
import { Icon, type NomeIcone } from "../componentes/Icon"
import { Ilustracao, type NomeIlustracao } from "../componentes/Ilustracao"

export type TipoEstado = "vazio" | "erro" | "sem-permissao" | "sem-conexao" | "sucesso"

const ICONE: Record<Exclude<TipoEstado, "vazio">, NomeIcone> = {
  erro: "error",
  "sem-permissao": "lock",
  "sem-conexao": "cloud_off",
  sucesso: "check_circle",
}

/** Só leva o "+" a ação que cria alguma coisa. */
const CRIA = /^(Fazer|Publicar|Anunciar|Indicar|Sugerir|Perguntar|Criar|Convidar)\b/

/** Textos que a moldura usa antes de qualquer tela de jornada carregar. */
export const TEXTOS_DO_MOLDE = {
  acoes: {
    entrar: "Entrar",
    tentarDeNovo: "Tentar de novo",
  },
  estados: {
    erro: "Não carregou",
    erroDetalhe: "Algo falhou. Confira a conexão e tente de novo.",
    semConexao: "Sem conexão",
    semConexaoDetalhe:
      "O que já estava salvo continua aqui. O app não envia nada sozinho: tente de novo quando a internet voltar.",
  },
  fila: {
    offline: "Sem conexão",
  },
  ajuda: {
    visitante: "Você está vendo sem conta. Crie a sua para perguntar, salvar e indicar.",
  },
} as const

/** Os cinco estados de toda tela. A ilustração (objeto, sem rosto) fica parada. */
export function Estado({
  tipo = "vazio",
  ilustracao = "busca",
  titulo,
  descricao,
  acao,
  onAcao,
  acaoSecundaria,
  className,
}: {
  tipo?: TipoEstado
  ilustracao?: NomeIlustracao
  titulo: string
  descricao?: string
  acao?: string
  onAcao?: () => void
  acaoSecundaria?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn("flex flex-col items-center px-8 py-10 text-center", className)}
      role={tipo === "erro" ? "alert" : undefined}
    >
      {tipo === "vazio" ? (
        <Ilustracao id={ilustracao} className="mb-4 size-28 rounded-folha" />
      ) : (
        <span
          className={cn(
            "mb-3 grid size-16 place-items-center rounded-folha",
            tipo === "erro" && "bg-muted text-fechado",
            tipo === "sem-permissao" && "bg-muted text-aviso",
            tipo === "sem-conexao" && "bg-muted text-muted-foreground",
            tipo === "sucesso" && "bg-secondary text-primary",
          )}
          aria-hidden="true"
        >
          <Icon name={ICONE[tipo]} className="text-titulo-1" />
        </span>
      )}
      <h2 className="disp text-titulo-2">{titulo}</h2>
      {descricao && <p className="mt-2 text-corpo text-muted-foreground">{descricao}</p>}
      {acao && onAcao && (
        <Botao
          className="mt-6"
          icone={
            tipo === "erro" ? "refresh" : tipo === "vazio" && CRIA.test(acao) ? "add" : undefined
          }
          onClick={onAcao}
        >
          {acao}
        </Botao>
      )}
      {acaoSecundaria && <div className="mt-2">{acaoSecundaria}</div>}
    </div>
  )
}

export const ESTADOS_DAS_TELAS: Record<
  TipoEstado,
  { titulo: string; descricao: string; acao: string }
> = {
  vazio: {
    titulo: "Nada por aqui ainda",
    descricao: "Quando alguém publicar, aparece aqui.",
    acao: "Começar",
  },
  erro: {
    titulo: "Não carregou",
    descricao: "Algo falhou. Confira a conexão e tente de novo.",
    acao: "Tentar de novo",
  },
  "sem-permissao": {
    titulo: "Você ainda não pode publicar",
    descricao: "Entre ou verifique sua conta para participar.",
    acao: "Verificar a conta",
  },
  "sem-conexao": {
    titulo: "Sem conexão",
    descricao:
      "O que já estava salvo continua aqui. O app não envia nada sozinho: tente de novo quando a internet voltar.",
    acao: "Ver o que salvei",
  },
  sucesso: { titulo: "Tudo certo", descricao: "Sua ação foi concluída.", acao: "Continuar" },
}
