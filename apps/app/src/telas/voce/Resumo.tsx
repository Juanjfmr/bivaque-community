import { useNavigate } from "@tanstack/react-router"
import { type ReactNode, useEffect, useRef, useState } from "react"
import {
  Avatar,
  Botao,
  CartaoChave,
  CenaRua,
  Esqueleto,
  Icon,
  LinhaAjuste,
  Lista,
  useDisposicao,
} from "@/src/ds"
import { irParaPerguntar } from "@/src/perguntas/navegacao"
import {
  useAvatarDaConta,
  useBairroDaConta,
  usePerfilDaConta,
  useVerificacaoDaConta,
} from "@/src/voce/consulta"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import { dataPorExtenso, iniciaisDoNome } from "@/src/voce/formato"
import { ITEM_CONVERSAS, OPCOES_DE_VOCE } from "@/src/voce/opcoes"
import { type SituacaoDaVerificacao, situacaoDaVerificacao } from "@/src/voce/verificacao"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"

function Carregando() {
  return (
    <div
      className="mx-auto grid w-full max-w-2xl gap-4 px-4 pt-2"
      role="status"
      aria-label="Carregando"
    >
      <div className="flex items-center gap-4">
        <Esqueleto variante="titulo" className="size-18 rounded-pilula" />
        <div className="grid flex-1 gap-2">
          <Esqueleto variante="titulo" className="w-2/3" />
          <Esqueleto variante="texto" className="w-1/2" />
        </div>
      </div>
      <Esqueleto variante="cartao" />
    </div>
  )
}

/** O estado da conta em uma linha, ao lado do bairro. */
function resumoDaSituacao(situacao: SituacaoDaVerificacao): string {
  if (situacao.nivel === 2) return "Conta confirmada"
  if (situacao.nivel === 0) return situacao.titulo
  return situacao.acao === "aguardar" ? "Documento em análise" : "Primeiro acesso, com CPF"
}

function Secao({
  id,
  titulo,
  texto,
  acao,
  children,
}: {
  id: string
  titulo: string
  texto?: string
  acao?: ReactNode
  children?: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="min-w-0 px-4 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="disp text-titulo-3">
          {titulo}
        </h2>
        {acao}
      </div>
      {texto !== undefined && (
        <p className="mt-1 text-corpo text-muted-foreground wrap-break-word">{texto}</p>
      )}
      {children !== null && <div className="mt-3 min-w-0">{children}</div>}
    </section>
  )
}

/* o que já aparece nas outras partes do resumo do celular não se repete na lista da conta */
const EM_OUTRO_LUGAR = ["editar", "contribuicoes", "salvos", "meu-negocio", "mudanca", "familia"]

/** O Você do celular: capa, quem é, o próximo passo e as listas da conta. */
function ResumoNoCelular({
  nome,
  foto,
  local,
  saida,
  salvos,
}: {
  nome: string
  foto: string | undefined
  local: string
  saida: string | null
  salvos: number
}) {
  const navegar = useNavigate()
  const verificacao = useVerificacaoDaConta()
  const nivel = verificacao.data?.nivel
  const raiz = useRef<HTMLDivElement>(null)
  const [rolou, setRolou] = useState(false)

  /* o nome sobe para a barra quando a capa sai da tela */
  useEffect(() => {
    const caixa = raiz.current?.closest("main")
    if (caixa === null || caixa === undefined) return
    const aoRolar = () => setRolou(caixa.scrollTop > 220)
    aoRolar()
    caixa.addEventListener("scroll", aoRolar, { passive: true })
    return () => caixa.removeEventListener("scroll", aoRolar)
  }, [])

  const situacao =
    verificacao.data !== undefined && nivel !== undefined
      ? situacaoDaVerificacao(nivel, verificacao.data.documento)
      : null
  const semNivel = verificacao.isError || (verificacao.data !== undefined && nivel === undefined)
  const recusado = verificacao.data?.documento === "needs_replacement"
  const linha = [
    ...(local === "" ? [] : [local]),
    ...(situacao === null ? [] : [resumoDaSituacao(situacao)]),
  ].join(". ")
  const ir = (href: string) => () => void navegar({ href })

  return (
    <div ref={raiz} className="-mt-6 min-w-0 pb-6">
      <div
        aria-hidden="true"
        className="sticky top-0 z-20 flex min-h-16 items-center gap-2 bg-background px-4 [@media(max-height:40rem)]:static"
      >
        {rolou && nome !== "" && (
          <Avatar
            {...(foto === undefined ? {} : { foto })}
            iniciais={iniciaisDoNome(nome)}
            tamanho="p"
          />
        )}
        <p className="disp min-w-0 text-titulo-3 wrap-break-word">
          {rolou && nome !== "" ? nome : "Você"}
        </p>
      </div>
      <CenaRua viva={false} className="h-34" />
      <div className="px-4">
        <span className="relative -mt-10 block w-fit rounded-pilula ring-4 ring-background">
          <Avatar
            {...(foto === undefined ? {} : { foto })}
            iniciais={iniciaisDoNome(nome)}
            tamanho="g"
            nome={nome}
          />
          {situacao?.nivel === 2 && (
            <span className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-pilula bg-background text-primary">
              <Icon name="verified" fill className="text-titulo-3" />
            </span>
          )}
        </span>
        <h1 className="disp mt-3 text-titulo-1 wrap-break-word">{nome === "" ? "Você" : nome}</h1>
        {linha !== "" && (
          <p className="mt-1 text-corpo text-muted-foreground wrap-break-word">{linha}</p>
        )}
        {saida !== null && (
          <p className="mt-1 text-corpo-p text-muted-foreground wrap-break-word">{saida}</p>
        )}
        {semNivel ? (
          <div role="alert" className="mt-3 grid justify-items-start gap-1">
            <p className="text-corpo-p text-fechado">
              {verificacao.isError
                ? mensagemDaFalha(verificacao.error, "verificacao")
                : "Não foi possível conferir sua verificação. Tente de novo."}
            </p>
            <Botao variante="texto" tamanho="p" onClick={() => void verificacao.refetch()}>
              Tentar de novo
            </Botao>
          </div>
        ) : (
          situacao !== null &&
          situacao.acao !== "nenhuma" && (
            <div className="mt-4 grid justify-items-start gap-3">
              {recusado && <p className="text-corpo wrap-break-word">{situacao.texto}</p>}
              <Botao
                {...(situacao.acao === "aguardar" ? {} : { icone: "verified" as const })}
                variante={situacao.acao === "aguardar" ? "tonal" : "principal"}
                onClick={ir("/voce?opcao=verificacao")}
              >
                {situacao.acao === "aguardar"
                  ? "Ver como está"
                  : recusado
                    ? "Enviar outro documento"
                    : "Confirmar que sou militar"}
              </Botao>
            </div>
          )
        )}
      </div>

      <Secao
        id="titulo-indicaria"
        titulo="Quem você indicaria?"
        texto="Um nome de confiança ajuda quem acabou de chegar."
      >
        <div className="grid justify-items-start gap-1">
          <Botao icone="handshake" onClick={ir("/negocios/sugerir")}>
            Indicar um negócio
          </Botao>
          <Botao
            variante="texto"
            onClick={() => void irParaPerguntar({ navegar, origem: "/voce" })}
          >
            Fazer uma pergunta
          </Botao>
        </div>
      </Secao>

      <Secao
        id="titulo-salvos"
        titulo="Salvos"
        /* a contagem do servidor só cobre desapegos: o caminho aos outros salvos fica sempre */
        acao={
          <Botao variante="texto" tamanho="p" className="-my-3 -mr-3" onClick={ir("/salvos")}>
            Ver salvos
          </Botao>
        }
        texto={
          salvos === 0
            ? "Guarde um negócio ou um desapego e ele fica aqui."
            : "Perguntas, desapegos e negócios que você guardou."
        }
      >
        {salvos === 0 ? (
          <div className="flex flex-wrap gap-2">
            <Botao variante="tonal" onClick={ir("/negocios")}>
              Ver negócios
            </Botao>
            <Botao variante="texto" onClick={ir("/comunidade?aba=desapegos")}>
              Ver desapegos
            </Botao>
          </div>
        ) : null}
      </Secao>

      <Secao id="titulo-familia" titulo="Sua família e seu trabalho">
        <CartaoChave
          titulo="Chave Familiar"
          texto="Convide alguém da sua família para entrar com a sua verificação."
          acao="Convidar familiar"
          onAcao={ir("/voce?opcao=familia")}
        />
        <Lista variante="linhas" className="mx-0 mt-3">
          <LinhaAjuste
            icone="storefront"
            titulo="Alguém em casa tem um negócio?"
            desc="Cuide da página dele e receba clientes da comunidade."
            onClick={ir("/meu-negocio")}
          />
          <LinhaAjuste
            icone="local_shipping"
            titulo="Vai mudar de cidade?"
            desc="Informe o mês e o app organiza a chegada."
            onClick={ir("/mudanca")}
          />
          <LinhaAjuste
            icone="list"
            titulo="Minhas contribuições"
            desc="Perguntas, desapegos e sugestões de negócio"
            onClick={ir("/voce?opcao=contribuicoes")}
          />
        </Lista>
      </Secao>

      <Secao id="titulo-conta" titulo="Conta e privacidade">
        <Lista variante="linhas" className="mx-0">
          <LinhaAjuste
            icone="manage_accounts"
            titulo="Editar perfil"
            {...(nome === "" ? {} : { desc: [nome, local].filter((p) => p !== "").join(", ") })}
            onClick={ir("/voce?opcao=editar")}
          />
          {[ITEM_CONVERSAS, ...OPCOES_DE_VOCE]
            .filter((opcao) => !EM_OUTRO_LUGAR.includes(opcao.id) && opcao.id !== "conta")
            .map((opcao) => (
              <LinhaAjuste
                key={opcao.id}
                icone={opcao.icone}
                titulo={opcao.titulo}
                onClick={ir(opcao.href)}
              />
            ))}
          <LinhaAjuste
            icone="logout"
            titulo="Sair da conta"
            desc="Também os documentos e a privacidade"
            onClick={ir("/voce?opcao=conta")}
          />
          <LinhaAjuste
            icone="delete_forever"
            titulo="Excluir conta"
            variante="perigo"
            onClick={ir("/apagar-conta")}
          />
        </Lista>
      </Secao>
    </div>
  )
}

/** O estado da verificação e o próximo passo real; sem número ou selo inventado. */
function BlocoDeVerificacao() {
  const verificacao = useVerificacaoDaConta()
  const navegar = useNavigate()
  const nivel = verificacao.data?.nivel
  const situacao =
    verificacao.data !== undefined && nivel !== undefined
      ? situacaoDaVerificacao(nivel, verificacao.data.documento)
      : null
  const semNivel = verificacao.data !== undefined && nivel === undefined

  return (
    <section aria-labelledby="titulo-verificacao" className="grid gap-2 rounded-folha bg-card p-4">
      <h2 id="titulo-verificacao" className="disp text-titulo-3">
        Verificação
      </h2>
      {verificacao.isError ? (
        <div role="alert" className="grid gap-2">
          <p className="text-corpo-p text-fechado">
            {mensagemDaFalha(verificacao.error, "verificacao")}
          </p>
          <Botao
            variante="texto"
            tamanho="p"
            className="self-start"
            onClick={() => void verificacao.refetch()}
          >
            Tentar de novo
          </Botao>
        </div>
      ) : semNivel ? (
        <div role="alert" className="grid gap-2">
          <p className="text-corpo-p text-fechado">
            Não foi possível conferir sua verificação. Tente de novo.
          </p>
          <Botao
            variante="texto"
            tamanho="p"
            className="self-start"
            onClick={() => void verificacao.refetch()}
          >
            Tentar de novo
          </Botao>
        </div>
      ) : situacao === null ? (
        <Esqueleto variante="texto" />
      ) : (
        <>
          <p className="text-corpo font-semibold wrap-break-word">{situacao.titulo}</p>
          <p className="text-corpo text-muted-foreground wrap-break-word">{situacao.texto}</p>
          {situacao.proximoPasso !== null && (
            <>
              <p className="text-corpo wrap-break-word">{situacao.proximoPasso}</p>
              {situacao.nivel === 1 && (
                <Botao
                  variante="tonal"
                  className="mt-1 self-start"
                  onClick={() => void navegar({ href: "/voce?opcao=verificacao" })}
                >
                  {situacao.acao === "aguardar" ? "Ver como está" : "Confirmar que sou militar"}
                </Botao>
              )}
              {situacao.acao === "cpf" && (
                <Botao
                  variante="tonal"
                  className="mt-1 self-start"
                  onClick={() => void navegar({ href: "/voce?opcao=verificacao" })}
                >
                  Confirmar vínculo
                </Botao>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}

/** A raiz do Você (`/voce`); no computador as opções ficam no menu ao lado. */
export function Resumo() {
  const disposicao = useDisposicao()
  const umaColuna = disposicao.umaColuna
  const consulta = usePerfilDaConta()
  const avatar = useAvatarDaConta()
  const bairro = useBairroDaConta()
  const navegar = useNavigate()
  const tela = telaDaLeitura(consulta)

  if (tela === "carregando") return <Carregando />
  if (tela === "sem-permissao") {
    return (
      <SemPermissaoDaSecao
        titulo="Não foi possível abrir o seu perfil"
        erro={consulta.error}
        acao="perfil"
      />
    )
  }
  if (tela === "sem-conexao") {
    return <SemConexaoDaSecao tentar={() => void consulta.refetch()} />
  }
  if (tela === "erro" || tela === "indisponivel" || consulta.data === undefined) {
    return (
      <FalhaDaSecao
        titulo="Não carregou seu perfil"
        erro={consulta.error}
        acao="perfil"
        tentar={() => void consulta.refetch()}
      />
    )
  }

  const perfil = consulta.data.perfil
  const nome = perfil.nome
  const foto = avatar.data?.url ?? undefined
  const iniciais = iniciaisDoNome(nome)
  const cidade = perfil.cidade.nome.trim()
  const bairroDaConta = bairro.data?.bairro ?? null
  const local = [bairroDaConta, cidade]
    .filter((parte): parte is string => parte !== null && parte !== "")
    .join(", ")
  const prazoDaSaida = perfil.outbound !== null ? dataPorExtenso(perfil.outbound.endsAt) : null

  if (umaColuna) {
    return (
      <ResumoNoCelular
        nome={nome}
        foto={foto}
        local={local}
        saida={
          perfil.outbound === null
            ? null
            : `Saída de ${perfil.outbound.nome}${prazoDaSaida === null ? "" : ` até ${prazoDaSaida}`}.`
        }
        salvos={consulta.data.contagens.salvos}
      />
    )
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
      <header className="flex flex-wrap items-center gap-4">
        <Avatar
          {...(foto === undefined ? {} : { foto })}
          iniciais={iniciais}
          tamanho="g"
          nome={nome}
        />
        <div className="min-w-0 flex-[1_1_10rem]">
          <h1 className="disp text-titulo-1 wrap-break-word">{nome === "" ? "Você" : nome}</h1>
          {local !== "" && (
            <p className="mt-1 text-corpo text-muted-foreground wrap-break-word">{local}</p>
          )}
          {perfil.outbound !== null && (
            <p className="mt-1 text-corpo-p text-muted-foreground wrap-break-word">
              Saída de {perfil.outbound.nome}
              {prazoDaSaida === null ? "" : ` até ${prazoDaSaida}`}.
            </p>
          )}
        </div>
        <Botao
          icone="edit"
          variante="tonal"
          onClick={() => void navegar({ href: "/voce?opcao=editar" })}
        >
          Editar perfil
        </Botao>
      </header>

      <BlocoDeVerificacao />

      <section aria-labelledby="titulo-indicaria" className="grid justify-items-start gap-2">
        <h2 id="titulo-indicaria" className="disp text-titulo-3">
          Quem você indicaria?
        </h2>
        <p className="text-corpo text-muted-foreground">
          Um nome de confiança ajuda quem acabou de chegar.
        </p>
        <Botao icone="storefront" onClick={() => void navegar({ href: "/negocios/sugerir" })}>
          Indicar um negócio
        </Botao>
      </section>

      <section aria-labelledby="titulo-atalhos" className="grid gap-2">
        <h2 id="titulo-atalhos" className="disp text-titulo-3">
          Atalhos
        </h2>
        <Lista variante="linhas" className="mx-0">
          <LinhaAjuste
            icone="list"
            titulo="Minhas contribuições"
            desc="Perguntas, desapegos e sugestões de negócio"
            onClick={() => void navegar({ href: "/voce?opcao=contribuicoes" })}
          />
          <LinhaAjuste
            icone="bookmark"
            titulo="Salvos"
            desc="Perguntas, desapegos e negócios que você guardou"
            onClick={() => void navegar({ href: "/salvos" })}
          />
          <LinhaAjuste
            icone="manage_accounts"
            titulo="Editar perfil e foto"
            onClick={() => void navegar({ href: "/voce?opcao=editar" })}
          />
        </Lista>
      </section>
    </div>
  )
}
