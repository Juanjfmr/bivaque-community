import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { caminhoComParametros } from "@/lib/navegacao/rotas"
import { useBusca } from "@/src/busca/consulta"
import { termoAceito } from "@/src/busca/termo-url"
import { Botao, CampoBusca, Esqueleto, Estado, Folha, FolhaCabecalho, Icon } from "@/src/ds"
import { useNegocios } from "@/src/negocios/consulta"
import { estadoComOrigemDaSugestao } from "@/src/negocios/navegacao"
import { guardarRascunhoDaSugestao, lerRascunhoDaSugestao } from "@/src/negocios/sugestao"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import type { NegocioEscolhido } from "@/src/perguntas/negocioDaResposta"
import { falaDe, servicoDaPergunta } from "@/src/perguntas/sugestoes"
import { useTextoParado } from "@/src/perguntas/useTextoParado"
import { escopoDaConta } from "@/src/sessao/cache"
import { LinhaDoNegocio, type NegocioDaLinha } from "./LinhaDoNegocio"

const POR_VEZ = 12
type Grupo = Readonly<{ titulo: string; negocios: readonly NegocioDaLinha[] }>

/** Responder com um negócio: os do assunto da pergunta vêm primeiro; a busca acha o resto. */
export function FolhaEscolherNegocio({
  aberta,
  onFechar,
  titulo,
  texto,
  aoEscolher,
}: {
  aberta: boolean
  onFechar: () => void
  titulo: string
  /** a pergunta inteira, para reconhecer o serviço; vazia, a folha mostra a cidade */
  texto: string
  aoEscolher: (negocio: NegocioEscolhido) => void
}) {
  const navegar = useNavigate()
  const escopo = escopoDaConta()
  const [procura, setProcura] = useState("")
  const [limite, setLimite] = useState(POR_VEZ)
  const digitado = procura.trim()
  const termo = termoAceito(useTextoParado(digitado)) ?? ""
  const servico = servicoDaPergunta(texto)
  const doAssunto = useBusca(servico)
  const achados = useBusca(termo)
  const cidade = useNegocios(null)

  const daCidade = cidade.data?.pages[0]?.negocios ?? []
  const assunto = (doAssunto.data?.negocios ?? []).filter((item) => falaDe(item.nome, servico))
  const vistos = new Set<string>()
  const grupos = (
    digitado === ""
      ? [
          { titulo: "Do assunto da pergunta", negocios: assunto },
          { titulo: "Que você salvou", negocios: daCidade.filter((item) => item.salvo) },
          /* sem ninguém do assunto, uma lista qualquer só atrapalharia */
          {
            titulo: "Outros negócios",
            negocios: assunto.length > 0 || texto === "" ? daCidade : [],
          },
        ]
      : [{ titulo: "", negocios: achados.data?.negocios ?? [] }]
  ).map(
    (grupo): Grupo => ({
      ...grupo,
      negocios: grupo.negocios.filter((item) => {
        if (vistos.has(item.id)) return false
        vistos.add(item.id)
        return true
      }),
    }),
  )
  const total = vistos.size
  const naTela = new Set([...vistos].slice(0, limite))
  const buscando = digitado !== "" && (termo !== (termoAceito(digitado) ?? "") || achados.isLoading)
  const falhou = digitado !== "" && !buscando && achados.isError
  const nada = digitado !== "" && !buscando && !falhou && total === 0
  const semAssunto = texto !== "" && digitado === "" && !doAssunto.isLoading && assunto.length === 0

  const incluir = () => {
    const caminho = caminhoComParametros("sugerir-negocio")
    if (caminho === null) return
    const rascunho = lerRascunhoDaSugestao(escopo)
    if (nada && rascunho.nome === "") {
      guardarRascunhoDaSugestao(escopo, { ...rascunho, nome: digitado })
    }
    onFechar()
    void navegar({ href: caminho, state: estadoComOrigemDaSugestao })
  }

  return (
    <Folha aberta={aberta} onFechar={onFechar} alta>
      <div className="flex min-h-0 flex-1 flex-col pb-3">
        <FolhaCabecalho titulo="Quem você indica?" descricao={titulo} />
        <div className="px-4 pb-2">
          <CampoBusca
            valor={procura}
            onChange={(valor) => {
              setProcura(valor)
              setLimite(POR_VEZ)
            }}
            rotulo="Buscar negócio"
            placeholder="Nome, produto ou serviço"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
          {grupos.map((grupo) => {
            const negocios = grupo.negocios.filter((item) => naTela.has(item.id))
            if (negocios.length === 0) return null
            return (
              <section key={grupo.titulo} aria-label={grupo.titulo || "Resultados"}>
                {grupo.titulo !== "" && (
                  <h3 className="pt-3 pb-1 text-corpo-p font-semibold text-muted-foreground">
                    {grupo.titulo}
                  </h3>
                )}
                <div className="divide-y divide-linha">
                  {negocios.map((item) => (
                    <LinhaDoNegocio
                      key={item.id}
                      negocio={item}
                      fim={<Icon name="add_circle" className="text-primary" />}
                      aoEscolher={() => {
                        aoEscolher({ id: item.id, nome: item.nome })
                        onFechar()
                      }}
                    />
                  ))}
                </div>
              </section>
            )
          })}
          {(buscando || (digitado === "" && doAssunto.isLoading)) && (
            <div role="status" aria-label="Procurando negócios">
              <Esqueleto variante="linha" />
              <Esqueleto variante="linha" />
            </div>
          )}
          {semAssunto && (
            <p className="py-4 text-corpo text-muted-foreground">
              Ainda não temos ninguém desse assunto. Procure pelo nome ou inclua quem você conhece.
            </p>
          )}
          {falhou && (
            <p role="alert" className="py-4 text-corpo-p text-fechado">
              {mensagemDaFalha(achados.error, "negocios")}
            </p>
          )}
          {nada && (
            <Estado
              tipo="vazio"
              ilustracao="busca"
              titulo={`“${digitado}” ainda não está aqui`}
              descricao="Você pode incluir em menos de um minuto."
            />
          )}
          {total > limite && (
            <Botao variante="texto" cheio onClick={() => setLimite((n) => n + POR_VEZ)}>
              Ver mais
            </Botao>
          )}
        </div>
        <div className="px-4 pt-2">
          <Botao
            cheio
            variante={nada ? "principal" : "tonal"}
            icone="add_business"
            onClick={incluir}
          >
            {nada
              ? `Incluir “${digitado.slice(0, 24)}”`
              : semAssunto
                ? "Incluir quem você conhece"
                : "Não está na lista"}
          </Botao>
        </div>
      </div>
    </Folha>
  )
}
