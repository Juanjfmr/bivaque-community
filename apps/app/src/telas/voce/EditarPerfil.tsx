import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { AreaDeTexto, Botao, Campo, CampoFoto, Entrada, ErroDoCampo, Esqueleto } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import {
  chaveDoAvatar,
  chaveDoPerfil,
  useAvatarDaConta,
  usePerfilDaConta,
} from "@/src/voce/consulta"
import { salvarPerfilComGuarda } from "@/src/voce/envio"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import {
  type CamposDoPerfil,
  camposDoPerfilDe,
  errosDoPerfil,
  primeiroErroDoPerfil,
} from "@/src/voce/perfil"
import {
  guardarRascunhoDoPerfil,
  lerRascunhoDoPerfil,
  limparRascunhoDoPerfil,
} from "@/src/voce/rascunho-perfil"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"

/** Editar o próprio perfil e a foto (`/voce?opcao=editar`). Texto preservado na falha. */
export function EditarPerfil() {
  const escopo = escopoDaConta()
  const consulta = usePerfilDaConta()
  const avatar = useAvatarDaConta()
  const cliente = useQueryClient()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "perfil"))).current
  const montado = useRef(true)
  const [editado, setEditado] = useState<CamposDoPerfil | undefined>(() =>
    lerRascunhoDoPerfil(escopo),
  )
  const [fotoNova, setFotoNova] = useState<string | undefined>(undefined)
  const [removerFoto, setRemoverFoto] = useState(false)
  const [fotoOcupada, setFotoOcupada] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [salvo, setSalvo] = useState(false)
  const [versaoDoFormulario, setVersaoDoFormulario] = useState(0)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const tela = telaDaLeitura(consulta)
  if (tela === "carregando") {
    return (
      <div
        className="mx-auto grid w-full max-w-2xl gap-3 px-4 pt-2"
        role="status"
        aria-label="Carregando"
      >
        <Esqueleto variante="titulo" />
        <Esqueleto variante="cartao" />
        <Esqueleto variante="cartao" />
      </div>
    )
  }
  if (tela === "sem-permissao") {
    return (
      <SemPermissaoDaSecao
        titulo="Não foi possível abrir a edição do perfil"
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
        titulo="Não carregou o seu perfil"
        erro={consulta.error}
        acao="perfil"
        tentar={() => void consulta.refetch()}
      />
    )
  }

  const base = camposDoPerfilDe(consulta.data.perfil)
  const campos = editado ?? base
  const erros = errosDoPerfil(campos)
  const primeiro = primeiroErroDoPerfil(erros)
  const bloqueado = primeiro !== "" || fotoOcupada
  const mostrarErro = (chave: keyof CamposDoPerfil): string | undefined =>
    tentou || campos[chave].trim() !== "" ? erros[chave] : undefined
  const fotoAtual = avatar.data?.url ?? undefined
  const previa = fotoNova ?? (removerFoto ? undefined : fotoAtual)

  const alterar = (mudanca: Partial<CamposDoPerfil>) => {
    const proximo = { ...campos, ...mudanca }
    setEditado(proximo)
    setSalvo(false)
    setErro("")
    if (proximo.nome === base.nome && proximo.bio === base.bio) limparRascunhoDoPerfil(escopo)
    else guardarRascunhoDoPerfil(escopo, proximo)
  }

  const trocarFoto = (nova: string | undefined) => {
    setSalvo(false)
    setErro("")
    if (nova === undefined) {
      setFotoNova(undefined)
      setRemoverFoto(true)
      return
    }
    setFotoNova(nova)
    setRemoverFoto(false)
  }

  const salvar = async () => {
    setTentou(true)
    setErro("")
    setSalvo(false)
    if (primeiro !== "" || fotoOcupada || guarda.ocupado() || enviando) return
    setEnviando(true)
    const resultado = await salvarPerfilComGuarda({
      guarda,
      dados: campos,
      fotoNova,
      removerFoto,
      mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
    })
    if (!montado.current) return
    setEnviando(false)
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      if (resultado.perfil !== null) {
        const perfil = resultado.perfil
        cliente.setQueryData(chaveDoPerfil(escopo), (anterior) =>
          anterior === undefined ? anterior : { ...anterior, perfil },
        )
      }
      setErro(resultado.mensagem)
      return
    }
    const perfil = resultado.perfil
    cliente.setQueryData(chaveDoPerfil(escopo), (anterior) =>
      anterior === undefined ? anterior : { ...anterior, perfil },
    )
    limparRascunhoDoPerfil(escopo)
    setEditado(undefined)
    setFotoNova(undefined)
    setRemoverFoto(false)
    setTentou(false)
    setSalvo(true)
    setVersaoDoFormulario((atual) => atual + 1)
    void cliente.invalidateQueries({ queryKey: chaveDoPerfil(escopo) })
    void cliente.invalidateQueries({ queryKey: chaveDoAvatar(escopo) })
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-4 px-4 pt-2 pb-4">
      <h1 className="disp text-titulo-2">Editar perfil e foto</h1>
      <form
        key={versaoDoFormulario}
        className="grid gap-4"
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault()
          void salvar()
        }}
      >
        <Campo
          id="perfil-nome"
          rotulo="Nome de exibição"
          ajuda="Como você aparece nas suas publicações. Use até 80 caracteres."
          erro={mostrarErro("nome")}
          className="gap-2"
        >
          <Entrada
            id="perfil-nome"
            name="nome"
            value={campos.nome}
            maxLength={80}
            autoComplete="name"
            disabled={enviando}
            onChange={(evento) => alterar({ nome: evento.target.value })}
          />
        </Campo>

        <Campo
          id="perfil-bio"
          rotulo="Apresentação"
          opcional
          contador={`${campos.bio.length}/300`}
          erro={mostrarErro("bio")}
          className="gap-2"
        >
          <AreaDeTexto
            id="perfil-bio"
            name="bio"
            value={campos.bio}
            maxLength={300}
            cresce
            disabled={enviando}
            onChange={(evento) => alterar({ bio: evento.target.value })}
          />
        </Campo>

        <div className="grid gap-2">
          <span className="text-corpo-p font-semibold">Sua foto</span>
          <CampoFoto
            {...(previa === undefined ? {} : { foto: previa })}
            onChange={trocarFoto}
            ocupado={fotoOcupada}
            setOcupado={setFotoOcupada}
            rotuloAdicionar="Adicionar foto (opcional)"
            rotuloPrevia="Sua foto"
          />
        </div>

        <ErroDoCampo>{erro}</ErroDoCampo>
        {salvo && (
          <p role="status" className="text-corpo font-semibold text-ok">
            Perfil atualizado.
          </p>
        )}
        <Botao
          type="submit"
          cheio
          carregando={enviando}
          textoCarregando="Salvando"
          disabled={bloqueado || enviando}
        >
          Salvar alterações
        </Botao>
      </form>
    </div>
  )
}
