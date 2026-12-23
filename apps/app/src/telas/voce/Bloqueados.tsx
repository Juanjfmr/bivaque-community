import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import type { PessoaBloqueada } from "@/lib/dados/voce"
import { Botao, ErroDoCampo, Esqueleto, Lista } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { chaveDosBloqueados, useBloqueadosDaConta } from "@/src/voce/consulta"
import { tentarDesbloquear } from "@/src/voce/envio"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import { dataPorExtenso } from "@/src/voce/formato"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { LayoutDeVoce } from "./LayoutDeVoce"

/** Pessoas bloqueadas (`/bloqueados`): quem está bloqueado e desbloquear. */
export function Bloqueados() {
  const escopo = escopoDaConta()
  const consulta = useBloqueadosDaConta()
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "bloqueados"))).current
  const montado = useRef(true)
  const [desbloqueandoId, setDesbloqueandoId] = useState<string | null>(null)
  const [erro, setErro] = useState("")
  const [aviso, setAviso] = useState("")

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const desbloquear = async (id: string) => {
    if (desbloqueandoId !== null || guarda.ocupado()) return
    setErro("")
    setAviso("")
    setDesbloqueandoId(id)
    const resultado = await tentarDesbloquear({
      guarda,
      id,
      mensagem: (falha) => mensagemDaFalha(falha, "desbloquear"),
    })
    if (!montado.current) return
    setDesbloqueandoId(null)
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      setErro(resultado.mensagem)
      return
    }
    setAviso("Pessoa desbloqueada.")
    cliente.setQueryData<readonly PessoaBloqueada[]>(chaveDosBloqueados(escopo), (anterior) =>
      anterior === undefined ? anterior : anterior.filter((pessoa) => pessoa.id !== id),
    )
    void cliente.invalidateQueries({ queryKey: chaveDosBloqueados(escopo) })
  }

  const tela = telaDaLeitura(consulta)
  let conteudo = (
    <div
      className="mx-auto grid w-full max-w-2xl gap-3 px-4 pt-2"
      role="status"
      aria-label="Carregando"
    >
      <Esqueleto variante="titulo" />
      <Esqueleto variante="cartao" />
    </div>
  )

  if (tela === "sem-permissao") {
    conteudo = (
      <SemPermissaoDaSecao
        titulo="Não foi possível abrir as pessoas bloqueadas"
        erro={consulta.error}
        acao="bloqueados"
      />
    )
  } else if (tela === "sem-conexao") {
    conteudo = <SemConexaoDaSecao tentar={() => void consulta.refetch()} />
  } else if (tela === "erro" || tela === "indisponivel" || consulta.data === undefined) {
    conteudo = (
      <FalhaDaSecao
        titulo="Não carregou as pessoas bloqueadas"
        erro={consulta.error}
        acao="bloqueados"
        tentar={() => void consulta.refetch()}
      />
    )
  } else if (tela === "dados") {
    const bloqueados = consulta.data
    conteudo = (
      <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-4 px-4 pt-2 pb-4">
        <header className="grid gap-1">
          <h1 className="disp text-titulo-2">Pessoas bloqueadas</h1>
          <p className="text-corpo text-muted-foreground">
            O bloqueio fecha a conversa nos dois sentidos e a pessoa não é avisada. O histórico
            continua legível.
          </p>
        </header>
        <ErroDoCampo>{erro}</ErroDoCampo>
        {bloqueados.length === 0 ? (
          <div className="rounded-folha bg-card px-4 py-6 text-center">
            <p className="text-corpo text-muted-foreground">
              Você não bloqueou ninguém. Quem você bloquear aparece aqui.
            </p>
            <Botao
              variante="tonal"
              className="mt-3"
              onClick={() => void navegar({ href: "/voce" })}
            >
              Voltar para Você
            </Botao>
          </div>
        ) : (
          <Lista variante="linhas" className="mx-0">
            {bloqueados.map((pessoa) => {
              const data = dataPorExtenso(pessoa.bloqueadoEm)
              return (
                <div key={pessoa.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <div className="min-w-0 flex-[1_1_10rem]">
                    <b className="block text-corpo font-semibold wrap-break-word">
                      {pessoa.nome ?? "Pessoa bloqueada"}
                    </b>
                    {data !== null && (
                      <span className="block text-corpo-p text-muted-foreground">
                        Bloqueada em {data}
                      </span>
                    )}
                  </div>
                  <Botao
                    variante="texto"
                    tamanho="p"
                    carregando={desbloqueandoId === pessoa.id}
                    textoCarregando="Desbloqueando"
                    disabled={desbloqueandoId !== null}
                    onClick={() => void desbloquear(pessoa.id)}
                  >
                    Desbloquear
                  </Botao>
                </div>
              )
            })}
          </Lista>
        )}
        {aviso !== "" && (
          <p role="status" className="text-corpo font-semibold text-ok">
            {aviso}
          </p>
        )}
      </div>
    )
  }

  return <LayoutDeVoce comVoltar>{conteudo}</LayoutDeVoce>
}
