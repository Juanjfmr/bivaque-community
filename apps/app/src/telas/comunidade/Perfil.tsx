import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import type { PerfilDeMembro } from "@/lib/dados/perfil"
import { FORCAS_ARMADAS } from "@/lib/voce/afiliacao"
import { BotaoIcone, Esqueleto, Estado, Lista, TEXTOS } from "@/src/ds"
import { estadoDaFalha, telaDaLeitura } from "@/src/perguntas/estado"
import { usePerfilDeMembro, voltarDoPerfil } from "@/src/perguntas/perfil"
import { caminhoDeEntrada } from "@/src/sessao/guarda"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { Capa } from "@/src/telas/voce/Capa"
import { dataPorExtenso } from "@/src/voce/formato"
import { AvisoDeFalha, SemConexao } from "./Estados"

function diaEHora(valor: string): string {
  const data = new Date(valor)
  if (Number.isNaN(data.getTime())) return ""
  return data.toLocaleString("pt-BR", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  })
}

/** Só o que o servidor liberou; o que falta não é explicado, para não revelar a escolha do dono. */
function ForcaEOm({ afiliacao }: { afiliacao: PerfilDeMembro["afiliacao"] }) {
  const forca = FORCAS_ARMADAS.find((item) => item.id === afiliacao.armedForce)?.rotulo ?? ""
  const itens = [
    ["Força", forca],
    ["Unidade (OM)", (afiliacao.om ?? "").trim()],
  ].filter(([, valor]) => valor !== "")
  if (itens.length === 0) return null
  return (
    <dl className="mt-4 grid gap-3 rounded-folha bg-card p-4">
      {itens.map(([rotulo, valor]) => (
        <div key={rotulo} className="min-w-0">
          <dt className="text-corpo-p text-muted-foreground">{rotulo}</dt>
          <dd className="text-corpo font-semibold wrap-break-word">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}

function Atividade({
  titulo,
  itens,
}: {
  titulo: string
  itens: readonly Readonly<{ id: string; texto: string; quando: string }>[]
}) {
  if (itens.length === 0) return null
  return (
    <section aria-label={titulo} className="min-w-0 pt-6">
      <h2 className="disp text-titulo-3">{titulo}</h2>
      <Lista variante="linhas" className="mx-0 mt-3">
        {itens.map((item) => (
          <div key={item.id} className="min-w-0 px-4 py-3">
            <p className="text-corpo whitespace-pre-line wrap-break-word">{item.texto}</p>
            {item.quando !== "" && (
              <p className="mt-1 text-corpo-p text-muted-foreground">{item.quando}</p>
            )}
          </div>
        ))}
      </Lista>
    </section>
  )
}

function Dados({ perfil }: { perfil: PerfilDeMembro }) {
  const nome = perfil.nome.trim()
  const semAtividade = perfil.publicacoes.length === 0 && perfil.eventos.length === 0
  /* a falta da confirmação não é dita: só aparece o que é afirmativo */
  const linha = [perfil.cidade.trim(), perfil.contaConfirmada ? "Conta confirmada" : ""]
    .filter((parte) => parte !== "")
    .join(". ")
  return (
    <div className="min-w-0 pb-6">
      <Capa
        nome={nome}
        semNome="Alguém da cidade"
        confirmada={perfil.contaConfirmada}
        linha={linha}
      />
      <div className="px-4">
        {perfil.bio.trim() !== "" && (
          <p className="mt-2 max-w-[62ch] text-corpo whitespace-pre-line wrap-break-word">
            {perfil.bio}
          </p>
        )}
        <ForcaEOm afiliacao={perfil.afiliacao} />
        <Atividade
          titulo="Encontros que organiza"
          itens={perfil.eventos.map((evento) => ({
            id: evento.id,
            texto: evento.titulo,
            quando: diaEHora(evento.comecaEm),
          }))}
        />
        <Atividade
          titulo="Publicações"
          itens={perfil.publicacoes.map((publicacao) => ({
            id: publicacao.id,
            texto: publicacao.texto.trim() === "" ? "Publicação sem texto" : publicacao.texto,
            quando: dataPorExtenso(publicacao.criadaEm) ?? "",
          }))}
        />
        {semAtividade && (
          <Estado
            tipo="vazio"
            ilustracao="docs"
            titulo="Nada para mostrar no perfil"
            descricao="Perguntas e respostas não ficam no perfil: elas estão na Comunidade."
          />
        )}
      </div>
    </div>
  )
}

/**
 * O perfil de outra pessoa (`/perfil/$id`): só leitura, com o que o servidor
 * deixa este leitor ver. É a única tela em que Força e OM de outra pessoa
 * aparecem. Fora da visibilidade é 404, sem dizer se a pessoa existe.
 */
export function Perfil() {
  const parametros = useParams({ strict: false }) as { id?: string }
  const id = typeof parametros.id === "string" ? parametros.id : ""
  const localizacao = useLocation()
  const navegar = useNavigate()
  const router = useRouter()
  const consulta = usePerfilDeMembro(id)
  const tela = id === "" ? "indisponivel" : telaDaLeitura(consulta)
  const caixa = useRef<HTMLDivElement>(null)
  const voltar = () =>
    void voltarDoPerfil(router, (localizacao.state as { origem?: unknown }).origem)

  const idAberto = consulta.data?.id ?? ""
  useEffect(() => {
    if (idAberto === "") return
    const titulo = caixa.current?.querySelector<HTMLElement>("h1")
    if (titulo === null || titulo === undefined) return
    titulo.tabIndex = -1
    titulo.focus({ preventScroll: true })
  }, [idAberto])

  let conteudo: ReactNode = (
    <div className="px-4 pt-2" role="status" aria-label="Carregando">
      <Esqueleto variante="titulo" className="mb-2" />
      <Esqueleto variante="texto" />
      <Esqueleto variante="cartao" className="mt-4" />
    </div>
  )
  if (tela === "indisponivel") {
    conteudo = (
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Perfil indisponível"
        descricao="Este perfil não existe ou não está disponível para você."
      />
    )
  } else if (tela === "sem-permissao") {
    const semSessao = consulta.error instanceof FalhaDaApi && consulta.error.codigo === "sem-sessao"
    conteudo = (
      <Estado
        tipo="sem-permissao"
        titulo="Não foi possível abrir este perfil"
        descricao={
          semSessao
            ? "Sua sessão expirou. Entre de novo para continuar."
            : "Sua conta não pode ver este perfil agora."
        }
        acao={semSessao ? TEXTOS.acoes.entrar : "Voltar"}
        onAcao={
          semSessao
            ? () =>
                void navegar({
                  href: caminhoDeEntrada(localizacao.pathname, localizacao.searchStr),
                })
            : voltar
        }
      />
    )
  } else if (tela === "sem-conexao") {
    conteudo = <SemConexao tentar={() => void consulta.refetch()} />
  } else if (tela === "erro") {
    conteudo = <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
  } else if (tela === "dados" && consulta.data !== undefined) {
    conteudo = (
      <>
        {consulta.isError && (
          <AvisoDeFalha
            texto={
              estadoDaFalha(consulta.error) === "sem-conexao"
                ? "Sem conexão. Confira a internet e tente de novo."
                : "Não foi possível atualizar este perfil."
            }
            tentar={() => void consulta.refetch()}
            className="px-4 pt-3"
          />
        )}
        <Dados perfil={consulta.data} />
      </>
    )
  }

  return (
    <div ref={caixa} className="-mx-4 min-w-0">
      <div className="mx-auto w-full max-w-2xl min-w-0">
        <header className="flex items-center px-2 py-2">
          <BotaoIcone icone="arrow_back" rotulo="Voltar" onClick={voltar} />
        </header>
        {conteudo}
      </div>
    </div>
  )
}
