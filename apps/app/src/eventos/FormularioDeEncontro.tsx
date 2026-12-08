"use client"

import { useEffect, useRef, useState } from "react"

import { EsqueletoDeLista } from "@/components/bivaque/esqueleto"
import { Sobreposicao } from "@/components/bivaque/sobreposicao"
import { criarEncontro, type Encontro, editarEncontro } from "@/lib/dados/eventos"
import { useCasca } from "@/src/contexto/casca"
import { excluirRascunho, guardarRascunho, lerRascunho } from "@/src/criar/rascunho"
import {
  type CampoDoEncontro,
  corpoDoEncontro,
  type ErrosDoEncontro,
  encontroValido,
  errosDoEncontro,
  foiAbortada,
  instanteDoEncontro,
  mensagemDaFalha,
  paraDataEHora,
  type RascunhoDoEncontro,
  rotuloDeDataHora,
} from "@/src/eventos/formulario"
import { AreaDeTexto, Botao, Campo } from "@/src/pecas/pecas"

const DESCRICAO_DA_FOLHA = "Quem pode ver é a cidade do encontro: ela vem do seu perfil."

type PropsDoFormulario = {
  readonly encontro?: Encontro
  readonly aoFechar: () => void
  readonly aoSalvar: (id: string) => void
}

/**
 * A folha de criar e editar encontro.
 *
 * A mesma folha serve às duas portas porque o corpo é o mesmo: só o alcance
 * muda de lado, e o alcance não está aqui — vem da sessão, no servidor. Em
 * edição o título já vem preenchido e o alcance original não é oferecido, que é
 * a proibição da cláusula R35.
 *
 * Data e hora são dois campos de texto em pt-BR (dd/mm/aaaa e 24 h): o campo
 * nativo de data segue o idioma do navegador e num navegador em inglês mostra
 * mm/dd/yyyy com AM/PM. O erro nasce no campo que o originou, e a ação primária
 * fica desligada enquanto os obrigatórios não fecham.
 *
 * Ao gravar, a tela vai para o detalhe do encontro gravado: o que aparece depois
 * é o que o banco devolveu, não o que o formulário achava que ia gravar.
 *
 * Sem cidade a chave do rascunho fica vazia: ler ali não acha nada e o efeito de
 * guardar regravaria esse vazio por cima do rascunho da cidade quando ela
 * chegasse. Em criação a folha espera a cidade; editar não usa rascunho e abre
 * sem ela (BUGCID-001).
 */
export function FormularioDeEncontro(props: PropsDoFormulario) {
  const { cidadeDeCasa } = useCasca()
  if (props.encontro === undefined && cidadeDeCasa === "") {
    return (
      <Sobreposicao
        id="folha"
        titulo="Novo encontro"
        descricao={DESCRICAO_DA_FOLHA}
        aoFechar={props.aoFechar}
      >
        <EsqueletoDeLista linhas={3} />
      </Sobreposicao>
    )
  }
  return (
    <FormularioDaCidade
      cidadeDeCasa={cidadeDeCasa}
      encontro={props.encontro}
      aoFechar={props.aoFechar}
      aoSalvar={props.aoSalvar}
    />
  )
}

function FormularioDaCidade({
  cidadeDeCasa,
  encontro,
  aoFechar,
  aoSalvar,
}: {
  readonly cidadeDeCasa: string
  readonly encontro: Encontro | undefined
  readonly aoFechar: () => void
  readonly aoSalvar: (id: string) => void
}) {
  const editando = encontro !== undefined
  const chave = `bivaque:f03:encontro:${cidadeDeCasa}`
  const [revisando, setRevisando] = useState(false)
  const [aviso, setAviso] = useState("")
  // Entrar na revisão leva o foco ao título dela: quem usa teclado ou leitor
  // de tela ouve o que vai ser criado antes de confirmar.
  const tituloDaRevisao = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (revisando) tituloDaRevisao.current?.focus()
  }, [revisando])
  const [rascunho, setRascunho] = useState<RascunhoDoEncontro>(() => {
    const quando =
      encontro === undefined ? { data: "", hora: "" } : paraDataEHora(encontro.comecaEm)
    const inicial = {
      titulo: encontro?.titulo ?? "",
      descricao: encontro?.descricao ?? "",
      data: quando.data,
      hora: quando.hora,
      local: encontro?.local ?? "",
    }
    return editando ? inicial : lerRascunho(chave, inicial)
  })
  useEffect(() => {
    if (!editando) guardarRascunho(chave, rascunho)
  }, [chave, editando, rascunho])
  // O erro de um campo aparece depois que a pessoa passou por ele: não acusa
  // quem ainda não digitou nada, e continua no lugar enquanto não for corrigido.
  const [tocados, setTocados] = useState<ReadonlySet<CampoDoEncontro>>(new Set())
  const [erroDoEnvio, setErroDoEnvio] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  // Fechar a folha cancela a gravação que ainda estava a caminho.
  const [controle] = useState(() => new AbortController())
  useEffect(() => () => controle.abort(), [controle])

  const erros: ErrosDoEncontro = errosDoEncontro(rascunho)
  const valido = encontroValido(rascunho)
  const quando = instanteDoEncontro(rascunho)
  const erroDe = (campo: CampoDoEncontro): string | null =>
    tocados.has(campo) ? (erros[campo] ?? null) : null
  const tocar = (campo: CampoDoEncontro): void =>
    setTocados((atual) => (atual.has(campo) ? atual : new Set(atual).add(campo)))
  const mudar = (pedaco: Partial<RascunhoDoEncontro>): void =>
    setRascunho((atual) => ({ ...atual, ...pedaco }))

  async function gravar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (salvando || !valido) return
    if (!editando && !revisando) {
      setRevisando(true)
      return
    }
    const corpo = corpoDoEncontro(rascunho)
    if (corpo === null) return
    setErroDoEnvio(null)
    setSalvando(true)
    try {
      let id: string
      if (encontro === undefined) {
        id = await criarEncontro(corpo, { signal: controle.signal })
      } else {
        await editarEncontro(encontro.id, corpo, { signal: controle.signal })
        id = encontro.id
      }
      if (!editando) excluirRascunho(chave)
      aoSalvar(id)
    } catch (falha: unknown) {
      if (!foiAbortada(falha)) {
        setRevisando(false)
        // O que a pessoa digitou continua na folha.
        setErroDoEnvio(mensagemDaFalha(falha, editando ? "editar" : "criar"))
      }
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Sobreposicao
      id="folha"
      formulario
      titulo={editando ? "Editar encontro" : "Novo encontro"}
      descricao={DESCRICAO_DA_FOLHA}
      aoFechar={aoFechar}
    >
      <form onSubmit={(evento) => void gravar(evento)} noValidate>
        <div className="pc pc-embutido grid gap-4">
          {revisando ? (
            <div data-revisao="encontro" className="grid gap-3">
              <h3
                ref={tituloDaRevisao}
                tabIndex={-1}
                className="font-semibold outline-none"
                data-titulo-da-revisao="encontro"
              >
                Revise seu encontro
              </h3>
              <p className="min-w-0 break-words">{rascunho.titulo}</p>
              <p className="min-w-0 break-words">
                {quando === null ? "" : rotuloDeDataHora(quando)}
              </p>
              <p className="min-w-0 break-words">{rascunho.local || "Local não informado"}</p>
              <p className="min-w-0 break-words">{rascunho.descricao}</p>
            </div>
          ) : (
            <>
              <Campo
                id="encontro-titulo"
                rotulo="Título"
                value={rascunho.titulo}
                onChange={(evento) => mudar({ titulo: evento.target.value })}
                onBlur={() => tocar("titulo")}
                erro={erroDe("titulo")}
                maxLength={200}
                autoComplete="off"
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo
                  id="encontro-data"
                  rotulo="Data"
                  value={rascunho.data}
                  onChange={(evento) => mudar({ data: evento.target.value })}
                  onBlur={() => tocar("data")}
                  erro={erroDe("data")}
                  ajuda="dia/mês/ano"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={10}
                  required
                />
                <Campo
                  id="encontro-hora"
                  rotulo="Hora"
                  value={rascunho.hora}
                  onChange={(evento) => mudar({ hora: evento.target.value })}
                  onBlur={() => tocar("hora")}
                  erro={erroDe("hora")}
                  ajuda="24 h, como 19:30"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={5}
                  required
                />
              </div>
              <p className="pc-apoio" aria-live="polite" data-quando-do-encontro="sim">
                {quando === null ? "" : rotuloDeDataHora(quando)}
              </p>
              <Campo
                id="encontro-local"
                rotulo="Local"
                value={rascunho.local}
                onChange={(evento) => mudar({ local: evento.target.value })}
                onBlur={() => tocar("local")}
                erro={erroDe("local")}
                ajuda="Ponto de referência público. Endereço residencial não vai no encontro."
                maxLength={200}
                autoComplete="off"
              />
              <AreaDeTexto
                id="encontro-descricao"
                rotulo="Sobre o encontro"
                value={rascunho.descricao}
                onChange={(evento) => mudar({ descricao: evento.target.value })}
                onBlur={() => tocar("descricao")}
                erro={erroDe("descricao")}
                rows={4}
              />
            </>
          )}
          {erroDoEnvio === null ? null : (
            <p role="alert" className="text-sm text-(--destructive)">
              {erroDoEnvio}
            </p>
          )}

          {aviso && <p role="status">{aviso}</p>}
          <div data-acoes-encontro="sim" className="flex flex-wrap justify-end gap-2">
            <Botao tom="texto" onClick={() => (revisando ? setRevisando(false) : aoFechar())}>
              {revisando ? "Editar" : "Cancelar"}
            </Botao>
            {!editando && !revisando && (
              <Botao
                tom="contorno"
                onClick={() =>
                  setAviso(
                    guardarRascunho(chave, rascunho)
                      ? "Rascunho salvo nesta aba."
                      : "Não foi possível salvar nesta aba. Seu texto continua aqui.",
                  )
                }
              >
                Salvar rascunho
              </Botao>
            )}
            <Botao
              tom="principal"
              type="submit"
              disabled={salvando || !valido}
              carregando={salvando}
            >
              {salvando
                ? "Salvando…"
                : editando
                  ? "Salvar"
                  : revisando
                    ? "Criar encontro"
                    : "Revisar encontro"}
            </Botao>
          </div>
        </div>
      </form>
    </Sobreposicao>
  )
}
