import { useState } from "react"
import { useBusca } from "@/src/busca/consulta"
import { termoAceito } from "@/src/busca/termo-url"
import { BarraAcao, Botao, CampoBusca, Esqueleto, Estado, Icon } from "@/src/ds"
import { useNegocios } from "@/src/negocios/consulta"
import { mensagemDaFalha } from "@/src/negocios/falha"
import { useTextoParado } from "@/src/perguntas/useTextoParado"
import { LinhaDoNegocio } from "@/src/telas/comunidade/LinhaDoNegocio"

const POR_VEZ = 12

/**
 * Antes de criar a página, a pessoa procura o próprio negócio: se ele já está no Bivaque, o
 * caminho é pedir para assumir. Falha na busca nunca impede de criar.
 */
export function ProcurarNegocio({
  aoEscolher,
  aoIncluir,
}: {
  aoEscolher: (id: string) => void
  /** `nome` é o que a pessoa digitou: a busca também traz nomes só parecidos */
  aoIncluir: (nome: string) => void
}) {
  const [procura, setProcura] = useState("")
  const [limite, setLimite] = useState(POR_VEZ)
  const digitado = procura.trim()
  const termo = termoAceito(useTextoParado(digitado)) ?? ""
  const achados = useBusca(termo)
  const cidade = useNegocios(null)

  const parado = termo === (termoAceito(digitado) ?? "")
  const negocios =
    digitado === "" ? (cidade.data?.pages[0]?.negocios ?? []) : (achados.data?.negocios ?? [])
  const buscando = digitado === "" ? cidade.isLoading : !parado || achados.isLoading
  const erro = digitado === "" ? cidade.error : achados.error
  const falhou = !buscando && erro !== null
  const nada = digitado !== "" && termo !== "" && !buscando && !falhou && negocios.length === 0

  return (
    <div className="grid min-w-0 gap-3">
      <CampoBusca
        id="meu-negocio-busca"
        valor={procura}
        onChange={(valor) => {
          setProcura(valor)
          setLimite(POR_VEZ)
        }}
        onLimpar={() => setProcura("")}
        rotulo="Buscar meu negócio"
        placeholder="Nome, produto ou serviço"
      />
      {!buscando && !falhou && negocios.length > 0 && (
        <section aria-label={digitado === "" ? "Já estão no Bivaque" : "Resultados"}>
          {digitado === "" && (
            <h2 className="pt-2 pb-1 text-corpo-p font-semibold text-muted-foreground">
              Já estão no Bivaque
            </h2>
          )}
          <div className="divide-y divide-linha">
            {negocios.slice(0, limite).map((negocio) => (
              <LinhaDoNegocio
                key={negocio.id}
                negocio={negocio}
                fim={<Icon name="chevron_right" className="text-primary" />}
                aoEscolher={() => aoEscolher(negocio.id)}
              />
            ))}
          </div>
          {negocios.length > limite && (
            <Botao variante="texto" cheio onClick={() => setLimite((atual) => atual + POR_VEZ)}>
              Ver mais
            </Botao>
          )}
        </section>
      )}
      {buscando && (
        <div role="status" aria-label="Procurando negócios">
          <Esqueleto variante="linha" />
          <Esqueleto variante="linha" />
        </div>
      )}
      {falhou && (
        <p role="alert" className="text-corpo-p text-fechado">
          {mensagemDaFalha(erro, "lista")}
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
      <BarraAcao rotulo="Criar a página">
        <Botao
          cheio
          variante={nada ? "principal" : "tonal"}
          icone="add_business"
          onClick={() => aoIncluir(digitado)}
        >
          {nada ? `Incluir “${digitado.slice(0, 24)}”` : "Meu negócio não está aqui"}
        </Botao>
      </BarraAcao>
    </div>
  )
}
