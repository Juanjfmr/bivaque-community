import { useQueryClient } from "@tanstack/react-query"
import type { MinhaFicha } from "@/lib/dados/negocios"
import { AreaDeTexto, Botao, Campo, Entrada, ErroDoCampo, proximoCampo, Selecao } from "@/src/ds"
import { guardarFichaNoCache, salvarFichaBase } from "@/src/meu-negocio/consulta"
import { errosDaFicha, primeiroErro } from "@/src/meu-negocio/partes"
import {
  apagarRascunhoSeAindaFor,
  lerRascunhos,
  type RascunhoDeFicha,
  rascunhoDaParte,
} from "@/src/meu-negocio/rascunho"
import { chaveDaParte, useEnvio } from "./useEnvio"

export function EditorDaFicha({
  escopo,
  ficha,
  categorias,
  tipoDaConta,
  rascunho,
  aoMudar,
  aoConcluir,
}: {
  escopo: string
  ficha: MinhaFicha
  categorias: readonly Readonly<{ id: string; nome: string }>[]
  tipoDaConta: "membro" | "prestador"
  rascunho: RascunhoDeFicha | undefined
  aoMudar: (rascunho: RascunhoDeFicha | null) => void
  aoConcluir: (aviso: string) => void
}) {
  const cliente = useQueryClient()
  const envio = useEnvio(chaveDaParte(escopo, "ficha"))
  const salvo = { nome: ficha.nome, categoria: ficha.categoria, descricao: ficha.descricao ?? "" }
  const nome = rascunho?.nome ?? salvo.nome
  const categoria = rascunho?.categoria ?? salvo.categoria
  const descricao = rascunho?.descricao ?? salvo.descricao
  const erros = errosDaFicha({ nome, categoria, descricao }, categorias)
  const tentou = envio.tentou

  const mudar = (proximo: Partial<{ nome: string; categoria: string; descricao: string }>) => {
    const valores = {
      nome: proximo.nome ?? nome,
      categoria: proximo.categoria ?? categoria,
      descricao: proximo.descricao ?? descricao,
    }
    envio.setErro("")
    const igual =
      valores.nome === salvo.nome &&
      valores.categoria === salvo.categoria &&
      valores.descricao === salvo.descricao
    aoMudar(igual ? null : { tipo: "ficha", ...valores })
  }

  const enviar = async () => {
    envio.setTentou(true)
    if (Object.keys(erros).length > 0) {
      envio.setErro(primeiroErro(erros))
      return
    }
    const enviado = rascunhoDaParte(lerRascunhos(escopo), "ficha")
    const resultado = await envio.executar("ficha", () =>
      salvarFichaBase(tipoDaConta, {
        nome: nome.trim(),
        categoria,
        descricao: descricao.trim(),
      }),
    )
    if (resultado.tipo !== "enviado") return
    guardarFichaNoCache(cliente, escopo, resultado.valor)
    if (apagarRascunhoSeAindaFor(escopo, "ficha", enviado)) aoConcluir("Salvo na sua página.")
  }

  return (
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
          onChange={(evento) => mudar({ nome: evento.target.value })}
        />
      </Campo>

      <Campo id="negocio-categoria" rotulo="Categoria" erro={tentou ? erros.categoria : undefined}>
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
        textoCarregando="Salvando"
      >
        Salvar
      </Botao>
    </form>
  )
}
