import { useLocation, useNavigate } from "@tanstack/react-router"
import { FalhaDaApi } from "@/lib/api/cliente"
import { Estado, LinhaAjuste, TEXTOS } from "@/src/ds"
import { estadoDaFalha, mensagemDaFalha } from "@/src/perguntas/estado"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { BotaoSalvarDaPergunta } from "./BotaoSalvarDaPergunta"

export function FalhaDaLista({ erro, tentar }: { erro: unknown; tentar: () => void }) {
  const navegar = useNavigate()
  const localizacao = useLocation()
  if (estadoDaFalha(erro) === "sem-permissao") {
    const semSessao = erro instanceof FalhaDaApi && erro.codigo === "sem-sessao"
    return (
      <Estado
        tipo="sem-permissao"
        titulo="Não foi possível abrir as perguntas"
        descricao={mensagemDaFalha(erro, "lista")}
        acao={semSessao ? TEXTOS.acoes.entrar : "Ver negócios"}
        onAcao={() =>
          void navegar({
            href: semSessao
              ? caminhoDeEntrada(localizacao.pathname, localizacao.searchStr)
              : "/negocios",
          })
        }
        className="mx-auto max-w-2xl"
      />
    )
  }
  return <ErroDeLeitura erro={erro} tentar={tentar} />
}

export function LinhaDaLista({
  id,
  titulo,
  descricao,
  atual = false,
  salva,
  salvando,
  aoAbrir,
  aoAlternarSalvar,
}: {
  id: string
  titulo: string
  descricao: string
  atual?: boolean
  salva: boolean | undefined
  salvando: boolean
  aoAbrir: () => void
  aoAlternarSalvar: (() => void) | undefined
}) {
  return (
    <div className="flex items-center gap-1 pr-2" data-pergunta={id} data-linha={id}>
      <LinhaAjuste
        icone="forum"
        titulo={titulo}
        desc={descricao}
        atual={atual}
        onClick={aoAbrir}
        className="min-w-0 flex-1"
      />
      {salva !== undefined && aoAlternarSalvar !== undefined && (
        <BotaoSalvarDaPergunta
          titulo={titulo}
          salva={salva}
          salvando={salvando}
          aoAlternar={aoAlternarSalvar}
        />
      )}
    </div>
  )
}
