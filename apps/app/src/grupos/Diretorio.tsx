import { Users } from "lucide-react"
import { useEffect, useState } from "react"
import { Botao } from "@/components/bivaque/botao"
import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { type ListaDeGrupos, lerGrupos } from "@/lib/dados/grupos"
import { useNavegacao, useSobreposicaoDaEntrada } from "@/lib/navegacao/react"
import { Vazio } from "@/src/pecas/pecas"
import { CriarGrupo } from "./CriarGrupo"
import { EstadoDaLeitura } from "./EstadoDaLeitura"

export function Diretorio({ aoPronto }: { aoPronto?: () => void }) {
  const navegacao = useNavegacao()
  // A porta de criar grupo mora aqui, e não no menu Criar: as escolhas de lá
  // são inventário fixo (casca.spec.ts). O dono natural do grupo é o diretório.
  const { aberto: criando, aoMudarAberto: setCriando } = useSobreposicaoDaEntrada("grupo-novo")
  const [dados, setDados] = useState<ListaDeGrupos | null>(null)
  const [erro, setErro] = useState<unknown>(null)
  const [rodada, setRodada] = useState(0)
  const [mais, setMais] = useState(false)
  const [erroMais, setErroMais] = useState(false)
  const [controle] = useState(() => new AbortController())
  useEffect(() => () => controle.abort(), [controle])
  // biome-ignore lint/correctness/useExhaustiveDependencies: rodada repete a leitura
  useEffect(() => {
    const pedido = new AbortController()
    setDados(null)
    setErro(null)
    void lerGrupos({ signal: pedido.signal })
      .then((lidos) => {
        if (pedido.signal.aborted) return
        setDados(lidos)
        // A carga da tela de cima espera esta leitura: é aqui que a lista fica
        // com a altura de verdade, e voltar de um grupo devolve a posição.
        aoPronto?.()
      })
      .catch((falha: unknown) => {
        if (pedido.signal.aborted) return
        setErro(falha)
        // A falha já tem tela própria: também libera a restauração.
        aoPronto?.()
      })
    return () => pedido.abort()
  }, [rodada])
  async function carregarMais() {
    if (!dados?.proximo || mais) return
    setMais(true)
    setErroMais(false)
    try {
      const pagina = await lerGrupos({ depois: dados.proximo, signal: controle.signal })
      if (!controle.signal.aborted)
        setDados({ ...pagina, grupos: [...dados.grupos, ...pagina.grupos] })
    } catch {
      if (!controle.signal.aborted) setErroMais(true)
    } finally {
      if (!controle.signal.aborted) setMais(false)
    }
  }
  if (erro) return <EstadoDaLeitura erro={erro} aoTentar={() => setRodada((r) => r + 1)} />
  if (!dados) return <EsqueletoDeLista linhas={3} />
  return (
    <div data-diretorio-grupos="sim" className="grid min-w-0 gap-3">
      <div className="flex justify-end">
        <Botao
          tom="tonal"
          icone="group_add"
          data-acao="criar-grupo"
          onClick={() => setCriando(true)}
        >
          Criar grupo
        </Botao>
      </div>
      {dados.grupos.length === 0 ? (
        <div data-estado="vazio">
          <Vazio
            icone={Users}
            headingLevel="h2"
            titulo="Ainda sem grupos nesta cidade"
            descricao="Grupos reúnem quem tem a mesma rotina, o mesmo ciclo ou o mesmo interesse."
          />
        </div>
      ) : (
        dados.grupos.map((grupo) => (
          <article
            key={grupo.id}
            className="grid min-w-0 gap-2 rounded-2xl bg-(--surface-lowest) p-4 ring-1 ring-(--outline-variant)"
          >
            <h2 className="break-words text-lg">{grupo.nome}</h2>
            <p className="min-w-0 break-words text-sm text-(--on-surface-variant)">
              {grupo.descricao}
            </p>
            <small>
              {grupo.fechado ? "Fechado" : "Aberto"}
              {grupo.membro ? " · Participando" : grupo.pendente ? " · Aguardando aprovação" : ""}
            </small>
            <Botao
              tom="tonal"
              onClick={() => void navegacao.irPara("grupo", { parametros: { id: grupo.id } })}
            >
              Ver grupo
            </Botao>
          </article>
        ))
      )}
      {erroMais ? <p role="alert">Não foi possível carregar mais grupos. Tente de novo.</p> : null}
      {dados.proximo ? (
        <Botao tom="tonal" disabled={mais} onClick={() => void carregarMais()}>
          {mais ? "Carregando…" : "Ver mais grupos"}
        </Botao>
      ) : null}
      {criando ? (
        <CriarGrupo
          aoFechar={() => setCriando(false)}
          // `replace`: o grupo criado toma o lugar da folha na entrada, senão o
          // Voltar de dentro do grupo reabriria a folha em vez do diretório.
          aoSalvar={(id) => void navegacao.irPara("grupo", { parametros: { id }, replace: true })}
        />
      ) : null}
    </div>
  )
}
