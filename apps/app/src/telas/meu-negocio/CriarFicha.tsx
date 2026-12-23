import { useQueryClient } from "@tanstack/react-query"
import { FalhaDaApi } from "@/lib/api/cliente"
import {
  AreaDeTexto,
  Botao,
  Campo,
  Entrada,
  ErroDoCampo,
  Faixa,
  proximoCampo,
  Selecao,
} from "@/src/ds"
import { chaveDaMinhaFicha, criarFichaBase, guardarFichaNoCache } from "@/src/meu-negocio/consulta"
import { errosDaFicha, primeiroErro } from "@/src/meu-negocio/partes"
import {
  apagarRascunhoSeAindaFor,
  lerRascunhos,
  type RascunhoDeFicha,
  rascunhoDaParte,
} from "@/src/meu-negocio/rascunho"
import { chaveDaParte, useEnvio } from "./useEnvio"

/** Quem ainda não tem ficha começa aqui: os campos que a rota de criação pede. */
export function CriarFicha({
  escopo,
  categorias,
  tipoDaConta,
  rascunho,
  aoMudar,
  aoCriar,
}: {
  escopo: string
  categorias: readonly Readonly<{ id: string; nome: string }>[]
  tipoDaConta: "membro" | "prestador"
  rascunho: RascunhoDeFicha | undefined
  aoMudar: (rascunho: RascunhoDeFicha | null) => void
  aoCriar: (aviso: string) => void
}) {
  const cliente = useQueryClient()
  const envio = useEnvio(chaveDaParte(escopo, "criar-ficha"))
  const nome = rascunho?.nome ?? ""
  const categoria = rascunho?.categoria ?? ""
  const descricao = rascunho?.descricao ?? ""
  const erros = errosDaFicha({ nome, categoria, descricao }, categorias)
  const tentou = envio.tentou

  const mudar = (proximo: Partial<{ nome: string; categoria: string; descricao: string }>) => {
    const valores = {
      nome: proximo.nome ?? nome,
      categoria: proximo.categoria ?? categoria,
      descricao: proximo.descricao ?? descricao,
    }
    envio.setErro("")
    const vazio = valores.nome === "" && valores.categoria === "" && valores.descricao === ""
    aoMudar(vazio ? null : { tipo: "ficha", ...valores })
  }

  const enviar = async () => {
    envio.setTentou(true)
    if (Object.keys(erros).length > 0) {
      envio.setErro(primeiroErro(erros))
      return
    }
    const enviado = rascunhoDaParte(lerRascunhos(escopo), "ficha")
    const resultado = await envio.executar("ficha", () =>
      criarFichaBase(tipoDaConta, {
        nome: nome.trim(),
        categoria,
        descricao: descricao.trim(),
      }),
    )
    if (resultado.tipo !== "enviado") {
      if (resultado.tipo === "falha" && resultado.falha instanceof FalhaDaApi) {
        const jaTem =
          resultado.falha.motivoDoServidor === "ja-tem-ficha" ||
          resultado.falha.codigo === "conflito"
        if (jaTem) void cliente.invalidateQueries({ queryKey: chaveDaMinhaFicha(escopo) })
      }
      return
    }
    guardarFichaNoCache(cliente, escopo, resultado.valor)
    if (apagarRascunhoSeAindaFor(escopo, "ficha", enviado)) {
      aoCriar("Sua página de negócio foi criada.")
    }
  }

  return (
    <div className="grid gap-4">
      <Faixa icone="storefront" tom="ceu">
        Conte o que você faz, onde atende e mostre seu trabalho. A página fica no Bivaque para as
        famílias da cidade encontrarem você.
      </Faixa>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          void enviar()
        }}
        onKeyDown={proximoCampo}
      >
        <Campo
          id="negocio-nome"
          rotulo="Nome do negócio"
          erro={tentou ? erros.nome : undefined}
          contador={`${nome.length}/80`}
        >
          <Entrada
            id="negocio-nome"
            value={nome}
            maxLength={80}
            autoComplete="off"
            placeholder="Ex.: Oficina do Zé"
            onChange={(evento) => mudar({ nome: evento.target.value })}
          />
        </Campo>

        <Campo
          id="negocio-categoria"
          rotulo="Categoria"
          erro={tentou ? erros.categoria : undefined}
        >
          <Selecao
            id="negocio-categoria"
            value={categoria}
            onChange={(evento) => mudar({ categoria: evento.target.value })}
          >
            <option value="">Escolha uma categoria</option>
            {categorias.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome}
              </option>
            ))}
          </Selecao>
        </Campo>

        <Campo
          id="negocio-descricao"
          rotulo="Descrição"
          opcional
          ajuda="Duas ou três frases, como você falaria a um cliente."
          erro={tentou ? erros.descricao : undefined}
          contador={`${descricao.length}/800`}
        >
          <AreaDeTexto
            id="negocio-descricao"
            className="min-h-32"
            value={descricao}
            maxLength={800}
            placeholder="Há quanto tempo trabalha, o que faz melhor, o que combina com o cliente"
            onChange={(evento) => mudar({ descricao: evento.target.value })}
          />
        </Campo>

        {envio.erro !== "" && <ErroDoCampo>{envio.erro}</ErroDoCampo>}

        <Botao
          type="submit"
          cheio
          arredondado="bloco"
          carregando={envio.enviando}
          textoCarregando="Criando"
        >
          Criar minha página
        </Botao>
      </form>
    </div>
  )
}
