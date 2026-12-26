import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import type { FiltrosDeLugares } from "@/lib/dados/lugares"
import { fontesDosLugares } from "@/src/busca/locais"
import {
  BarraVoltar,
  Botao,
  Campo,
  CampoBusca,
  contar,
  Esqueleto,
  Estado,
  Interruptor,
  Selecao,
  usePassou,
} from "@/src/ds"
import { useLugares } from "@/src/lugares/consulta"
import {
  caminhoDosLugares,
  filtrosDaUrl,
  usePerguntarSobre,
  useVoltarPara,
} from "@/src/lugares/navegacao"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { useIrPara } from "@/src/telas/explorar/navegacao"
import { AvisoDaFonte, LinhaDoLugar } from "./LinhaDoLugar"

const ESPERA_MS = 300

const TEXTOS_DA_AREA = {
  "": ["Saúde e escolas", "Pediatra, hospital, creche"],
  saude: ["Médicos, hospitais e postos", "Pediatra, hospital, posto"],
  escolas: ["Escolas e creches", "Nome da escola ou bairro"],
} as const

/** Todos os lugares da lista oficial que combinam, com filtros guardados no endereço. */
export function Lugares() {
  const { searchStr } = useLocation()
  const navegar = useNavigate()
  const ir = useIrPara()
  const voltar = useVoltarPara("busca")
  const perguntarSobre = usePerguntarSobre()
  const filtros = filtrosDaUrl(searchStr)
  const [texto, setTexto] = useState(filtros.q)
  const espera = useRef(0)
  const [marca, passou] = usePassou(true)
  const consulta = useLugares(filtros)

  useEffect(() => () => window.clearTimeout(espera.current), [])

  const irPara = (novos: Partial<FiltrosDeLugares>) => {
    void navegar({ href: caminhoDosLugares({ ...filtros, ...novos }), replace: true })
  }
  /* outra procura traz outras opções: os filtros antigos podem nem existir nela */
  const procurar = (valor: string) => {
    setTexto(valor)
    window.clearTimeout(espera.current)
    espera.current = window.setTimeout(
      () => irPara({ q: valor, faz: "", bairro: "" }),
      valor === "" ? 0 : ESPERA_MS,
    )
  }

  const [titulo, exemplo] = TEXTOS_DA_AREA[filtros.area]
  const primeira = consulta.data?.pages[0]
  const lugares = consulta.data?.pages.flatMap((pagina) => pagina.lugares) ?? []
  const escolas = filtros.area === "escolas" || primeira?.soEscolas === true
  const soPublica = escolas ? "Só escola pública" : "Só SUS e rede pública"
  const temFiltro = filtros.faz !== "" || filtros.bairro !== "" || filtros.publica
  const perto = primeira?.bairro ?? null
  /* sem termo nem área não há o que listar: a pessoa apagou a procura */
  const semProcura = filtros.area === "" && filtros.q.trim() === ""

  return (
    <div className="-mx-4 -mt-6 min-w-0">
      <div className="mx-auto w-full max-w-3xl">
        <BarraVoltar titulo={titulo} rolado={passou} onVoltar={voltar} />
        <div className="px-4 pb-6">
          <h1 className="disp text-titulo-1 leading-9 font-bold">{titulo}</h1>
          <span ref={marca} aria-hidden="true" className="block h-px" />
          <CampoBusca
            id="lugares-busca"
            valor={texto}
            onChange={procurar}
            placeholder={exemplo}
            rotulo="Buscar em saúde e escolas"
            className="mt-3"
          />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3 pt-3">
            <Campo id="lugares-faz" rotulo={escolas ? "Etapa" : "Especialidade"}>
              <Selecao value={filtros.faz} onChange={(ev) => irPara({ faz: ev.target.value })}>
                <option value="">Todas</option>
                {opcoes(primeira?.especialidades, filtros.faz)}
              </Selecao>
            </Campo>
            <Campo id="lugares-bairro" rotulo="Bairro">
              <Selecao
                value={filtros.bairro}
                onChange={(ev) => irPara({ bairro: ev.target.value })}
              >
                <option value="">Todos</option>
                {opcoes(primeira?.bairros, filtros.bairro)}
              </Selecao>
            </Campo>
          </div>
          <div className="flex min-h-14 items-center justify-between gap-4">
            <span className="text-corpo font-semibold">{soPublica}</span>
            <Interruptor
              aria-label={soPublica}
              checked={filtros.publica}
              onCheckedChange={(publica) => irPara({ publica })}
            />
          </div>

          {semProcura ? (
            <p className="pt-2 text-corpo-p text-muted-foreground">
              Escreva o que você procura: uma especialidade, um hospital ou uma escola.
            </p>
          ) : consulta.isPending ? (
            <div className="grid gap-4 pt-2">
              <Esqueleto variante="linha" />
              <Esqueleto variante="linha" />
              <Esqueleto variante="linha" />
            </div>
          ) : primeira === undefined ? (
            <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
          ) : lugares.length === 0 ? (
            <Estado
              tipo="vazio"
              ilustracao="busca"
              titulo="Nenhum lugar com essa busca"
              descricao="Tente outra palavra ou tire os filtros."
              acao={temFiltro ? "Tirar filtros" : "Perguntar às famílias"}
              onAcao={() =>
                temFiltro
                  ? irPara({ faz: "", bairro: "", publica: false })
                  : perguntarSobre(filtros.q)
              }
            />
          ) : (
            <>
              <p role="status" className="num pt-1 text-corpo-p text-muted-foreground">
                {contar(primeira.total, "lugar", "lugares")}
                {filtros.bairro === "" && perto !== null && lugares[0]?.bairro === perto
                  ? `. Primeiro, os do bairro ${perto}.`
                  : ""}
              </p>
              <div className="divide-y divide-linha">
                {lugares.map((lugar) => (
                  <div key={lugar.id}>
                    <LinhaDoLugar
                      lugar={lugar}
                      termo={filtros.q}
                      escolhida={filtros.faz}
                      aoAbrir={() => ir("lugar", { id: lugar.id })}
                    />
                  </div>
                ))}
              </div>
              {consulta.isFetchNextPageError && (
                <p role="alert" className="pt-2 text-corpo-p text-fechado">
                  Não foi possível carregar mais lugares. Tente de novo.
                </p>
              )}
              {consulta.hasNextPage && (
                <Botao
                  variante="tonal"
                  cheio
                  className="mt-2"
                  carregando={consulta.isFetchingNextPage}
                  onClick={() => void consulta.fetchNextPage()}
                >
                  Mostrar mais
                </Botao>
              )}
              <AvisoDaFonte fontes={fontesDosLugares(lugares)} className="pt-6" />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** As opções com a contagem. A escolhida continua na lista mesmo se sair dela. */
function opcoes(itens: readonly (readonly [string, number])[] = [], escolhida: string) {
  return (
    <>
      {escolhida !== "" && !itens.some(([nome]) => nome === escolhida) && (
        <option value={escolhida}>{escolhida}</option>
      )}
      {itens.map(([nome, quantos]) => (
        <option key={nome} value={nome}>{`${nome} (${quantos})`}</option>
      ))}
    </>
  )
}
